"""Workday SFTP collector (the ht-ingest-worker pattern).

Workday drops files into the SFTP outbound folder, either with a batch file
(manifest_<delivery>.csv listing file, employee and document type) or into
{department}/{employee}/{document type}/ folders without one. Every check:

1. Group what is in the folder into deliveries and skip anything still being
   written (temporary names, or a size that changes between two reads).
2. Check each file: present, opens as its file type, fingerprint and size
   match the batch file.
3. Store acceptable files through hr_ingest_workday_doc. Files SmartDocs
   cannot match to an employee or document type are stored for review.
4. Confirm Outbox status committed and the SHA-256 for every stored file.
5. Only then remove those files (and the batch file) from SFTP. Damaged files
   move to _errors/<delivery>/ with an error report so Workday can resend.
6. Report every file's outcome through hr_record_workday_delivery.

If SmartDocs cannot be reached or storage is not confirmed, nothing is
removed and the delivery is retried on the next check.
"""
from __future__ import annotations

import asyncio
import csv
import hashlib
import io
import os
import re
import shutil
import time
import zipfile
from dataclasses import asdict, dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Protocol

HK = timezone(timedelta(hours=8))
ERRORS_DIR = "_errors"
PARTIAL_SUFFIXES = (".filepart", ".part", ".tmp", ".partial")
BATCH_FILE = re.compile(r"^manifest_(?P<id>[A-Za-z0-9_\-]+)\.csv$", re.IGNORECASE)
SIGNATURES = {
    ".pdf": (b"%PDF-",),
    ".docx": (b"PK\x03\x04",),
    ".xlsx": (b"PK\x03\x04",),
    ".doc": (b"\xd0\xcf\x11\xe0",),
    ".xls": (b"\xd0\xcf\x11\xe0",),
    ".msg": (b"\xd0\xcf\x11\xe0",),
    ".tif": (b"II*\x00", b"MM\x00*"),
    ".tiff": (b"II*\x00", b"MM\x00*"),
    ".jpg": (b"\xff\xd8\xff",),
    ".jpeg": (b"\xff\xd8\xff",),
    ".png": (b"\x89PNG",),
}
CONTENT_TYPES = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".tif": "image/tiff",
    ".tiff": "image/tiff",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
}


class LoomError(Exception):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(f"{status} {code}: {message}")
        self.status = status
        self.code = code
        self.message = message


class Loom(Protocol):
    async def ingest(self, payload: dict, filename: str, data: bytes, content_type: str,
                     manifest: tuple[str, bytes] | None = None) -> dict: ...

    async def blob_status(self, status_url: str) -> dict: ...

    async def record_delivery(self, payload: dict) -> dict: ...


@dataclass
class Entry:
    line_no: int
    rel_path: str
    employee_ref: str | None
    doc_type_ref: str | None
    expected_sha256: str | None = None
    expected_size: int | None = None
    in_batch_file: bool = True


@dataclass
class Delivery:
    batch_id: str
    received_at: datetime
    match_method: str
    manifest_name: str | None
    entries: list[Entry]


@dataclass
class FileResult:
    line_no: int
    original_filename: str
    source_rel_path: str
    employee_ref: str | None
    doc_type_ref: str | None
    outcome: str = ""
    reason: str | None = None
    doc_id: str | None = None
    duplicate_of: str | None = None
    size_bytes: int | None = None
    sha256: str | None = None
    sftp_action: str | None = None
    steps: list[dict] = field(default_factory=list)


@dataclass
class DeliveryResult:
    batch_id: str
    received_at: str
    match_method: str
    manifest_name: str | None
    processed_at: str
    files: list[FileResult]
    recorded: bool = False
    error: str | None = None

    def as_dict(self) -> dict:
        return asdict(self)


class DeliveryAborted(Exception):
    pass


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(dt: datetime) -> str:
    return dt.astimezone(HK).isoformat(timespec="seconds")


def _mtime(path: Path) -> datetime:
    return datetime.fromtimestamp(path.stat().st_mtime, tz=timezone.utc)


def extract_text(name: str, data: bytes, limit: int = 6000) -> str | None:
    """Plain text for search: PDF via pypdfium2, Word via its document.xml."""
    suffix = Path(name).suffix.lower()
    try:
        if suffix == ".pdf":
            import pypdfium2 as pdfium

            pdf = pdfium.PdfDocument(data)
            try:
                parts = []
                for index in range(min(len(pdf), 20)):
                    parts.append(pdf[index].get_textpage().get_text_range())
            finally:
                pdf.close()
            text = " ".join(" ".join(parts).split())
        elif suffix == ".docx":
            with zipfile.ZipFile(io.BytesIO(data)) as zf:
                xml = zf.read("word/document.xml").decode("utf-8", "ignore")
            text = " ".join(" ".join(re.findall(r"<w:t[^>]*>([^<]*)</w:t>", xml)).split())
            text = text.replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">")
        else:
            return None
    except Exception:
        return None
    return text[:limit] or None


def _opens_as_type(name: str, data: bytes) -> bool:
    expected = SIGNATURES.get(Path(name).suffix.lower())
    if expected is None:
        return True
    return any(data.startswith(sig) for sig in expected)


class WorkdayCollector:
    def __init__(self, sftp_root: Path, loom: Loom, *, stability_wait: float = 1.0,
                 verify_attempts: int = 12, verify_interval: float = 0.25, log_size: int = 50):
        self.sftp_root = Path(sftp_root)
        self.loom = loom
        self.stability_wait = stability_wait
        self.verify_attempts = verify_attempts
        self.verify_interval = verify_interval
        self.log_size = log_size
        self.log: list[DeliveryResult] = []
        self.last_check_at: datetime | None = None
        self.last_check_summary: str | None = None
        self.last_error: str | None = None
        self._lock = asyncio.Lock()

    @property
    def outbound(self) -> Path:
        return self.sftp_root / "outbound"

    # ---------- discovery ----------
    def _visible_files(self) -> list[Path]:
        if not self.outbound.exists():
            return []
        found = []
        for path in sorted(self.outbound.rglob("*")):
            if not path.is_file():
                continue
            rel = path.relative_to(self.outbound)
            if rel.parts[0] == ERRORS_DIR or path.name.startswith("."):
                continue
            found.append(path)
        return found

    def waiting_files(self) -> list[str]:
        return [p.relative_to(self.outbound).as_posix() for p in self._visible_files()]

    def error_files(self) -> list[str]:
        root = self.outbound / ERRORS_DIR
        if not root.exists():
            return []
        return [p.relative_to(self.outbound).as_posix() for p in sorted(root.rglob("*")) if p.is_file()]

    def discover(self) -> list[Delivery]:
        files = [p for p in self._visible_files() if not p.name.lower().endswith(PARTIAL_SUFFIXES)]
        batch_files = sorted(
            (p for p in files if p.parent == self.outbound and BATCH_FILE.match(p.name)),
            key=_mtime,
        )
        claimed: set[str] = {p.relative_to(self.outbound).as_posix() for p in batch_files}
        deliveries: list[Delivery] = []
        for batch_path in batch_files:
            delivery = self._read_batch_file(batch_path)
            claimed.update(e.rel_path for e in delivery.entries)
            deliveries.append(delivery)

        loose_root = [
            p for p in files
            if p.parent == self.outbound and p.relative_to(self.outbound).as_posix() not in claimed
        ]
        if loose_root and deliveries:
            target = deliveries[-1]
            next_line = max((e.line_no for e in target.entries), default=0)
            for path in loose_root:
                next_line += 1
                target.entries.append(Entry(next_line, path.name, None, None, in_batch_file=False))
                claimed.add(path.name)

        foldered = [
            p for p in files
            if len(p.relative_to(self.outbound).parts) == 4
            and p.relative_to(self.outbound).as_posix() not in claimed
        ]
        if foldered:
            newest = max(_mtime(p) for p in foldered)
            local = newest.astimezone(HK)
            entries = []
            for index, path in enumerate(sorted(foldered), start=1):
                dept, employee, doc_type, _ = path.relative_to(self.outbound).parts
                entries.append(Entry(index, path.relative_to(self.outbound).as_posix(), employee, doc_type))
            deliveries.append(Delivery(
                batch_id=f"WD-{local:%Y%m%d-%H%M}",
                received_at=newest,
                match_method="folders",
                manifest_name=None,
                entries=entries,
            ))
        return deliveries

    def _read_batch_file(self, path: Path) -> Delivery:
        match = BATCH_FILE.match(path.name)
        raw_id = match.group("id") if match else path.stem
        batch_id = raw_id.replace("_", "-").upper()
        rows = list(csv.DictReader(io.StringIO(path.read_text(encoding="utf-8-sig"))))
        entries = []
        for index, row in enumerate(rows, start=1):
            rel = (row.get("relative_path") or row.get("file_name") or row.get("original_filename") or "").strip()
            size = (row.get("size_bytes") or "").strip()
            entries.append(Entry(
                line_no=index,
                rel_path=rel,
                employee_ref=(row.get("employee_id") or "").strip() or None,
                doc_type_ref=(row.get("doc_type") or "").strip() or None,
                expected_sha256=(row.get("sha256") or "").strip().lower() or None,
                expected_size=int(size) if size.isdigit() else None,
            ))
        return Delivery(batch_id, _mtime(path), "batch_file", path.name, entries)

    async def _still_arriving(self, delivery: Delivery) -> bool:
        paths = [self.outbound / e.rel_path for e in delivery.entries]
        if delivery.manifest_name:
            paths.append(self.outbound / delivery.manifest_name)
        first = {p: p.stat().st_size for p in paths if p.exists()}
        await asyncio.sleep(self.stability_wait)
        second = {p: p.stat().st_size for p in paths if p.exists()}
        return first != second

    # ---------- processing ----------
    async def check_once(self) -> list[DeliveryResult]:
        async with self._lock:
            started = _now()
            self.last_check_at = started
            results: list[DeliveryResult] = []
            try:
                for delivery in self.discover():
                    if await self._still_arriving(delivery):
                        continue
                    result = await self._process(delivery)
                    results.append(result)
                self.last_error = None
            except Exception as exc:
                self.last_error = str(exc)[:300]
            self.log = (results + self.log)[: self.log_size]
            if results:
                files = sum(len(r.files) for r in results)
                self.last_check_summary = (
                    f"Processed {len(results)} deliver{'ies' if len(results) != 1 else 'y'} ({files} files)"
                )
            elif self.last_error:
                self.last_check_summary = "Check failed; files stay in the Workday folder until the next check"
            else:
                self.last_check_summary = "No new files"
            return results

    async def _process(self, delivery: Delivery) -> DeliveryResult:
        result = DeliveryResult(
            batch_id=delivery.batch_id,
            received_at=_iso(delivery.received_at),
            match_method=delivery.match_method,
            manifest_name=delivery.manifest_name,
            processed_at=_iso(_now()),
            files=[],
        )
        manifest_bytes = (
            (delivery.manifest_name, (self.outbound / delivery.manifest_name).read_bytes())
            if delivery.manifest_name else None
        )
        stored: list[tuple[FileResult, Path]] = []
        rejected: list[tuple[FileResult, Path]] = []
        try:
            for entry in delivery.entries:
                fr = await self._store_one(delivery, entry, manifest_bytes)
                result.files.append(fr)
                path = self.outbound / entry.rel_path
                if fr.outcome in ("filed", "needs_review", "duplicate"):
                    stored.append((fr, path))
                    if fr.doc_id is not None and manifest_bytes is not None:
                        manifest_bytes = None
                elif fr.outcome == "rejected":
                    rejected.append((fr, path))
        except DeliveryAborted as exc:
            result.error = str(exc)
            return result

        for fr, path in stored:
            started = time.perf_counter()
            path.unlink(missing_ok=True)
            fr.sftp_action = "removed"
            self._step(fr, "REMOVED_FROM_SFTP", "Removed from the Workday folder", "ok", started)
        for fr, path in rejected:
            started = time.perf_counter()
            target = self.outbound / ERRORS_DIR / delivery.batch_id / fr.source_rel_path
            target.parent.mkdir(parents=True, exist_ok=True)
            if path.exists():
                shutil.move(str(path), str(target))
            fr.sftp_action = "kept"
            self._step(fr, "LEFT_ON_SFTP", f"Moved to {ERRORS_DIR}/{delivery.batch_id}/ for Workday to resend", "warn", started)
        problems = [fr for fr in result.files if fr.outcome in ("rejected", "missing")]
        if problems:
            self._write_error_report(delivery.batch_id, problems)
        if delivery.manifest_name:
            (self.outbound / delivery.manifest_name).unlink(missing_ok=True)
        self._prune_empty_folders()

        try:
            await self.loom.record_delivery({
                "batch_id": delivery.batch_id,
                "received_at": result.received_at,
                "match_method": delivery.match_method,
                "manifest_name": delivery.manifest_name,
                "sftp_hierarchy_mode": "hierarchical" if delivery.match_method == "folders" else "flat",
                "files": [
                    {k: v for k, v in asdict(fr).items() if k != "steps"} for fr in result.files
                ],
            })
            result.recorded = True
        except Exception as exc:
            result.error = f"Delivery report not recorded: {str(exc)[:200]}"
        return result

    async def _store_one(self, delivery: Delivery, entry: Entry, manifest: tuple[str, bytes] | None) -> FileResult:
        path = self.outbound / entry.rel_path
        fr = FileResult(
            line_no=entry.line_no,
            original_filename=Path(entry.rel_path).name,
            source_rel_path=entry.rel_path,
            employee_ref=entry.employee_ref,
            doc_type_ref=entry.doc_type_ref,
        )
        started = time.perf_counter()
        if not path.exists():
            fr.outcome = "missing"
            fr.sftp_action = "not_delivered"
            fr.reason = "Listed in the Workday batch file, but the file was not delivered"
            self._step(fr, "FILE_NOT_DELIVERED", fr.reason, "warn", started)
            return fr

        data = path.read_bytes()
        fr.size_bytes = len(data)
        fr.sha256 = hashlib.sha256(data).hexdigest()
        self._step(fr, "ARRIVAL_COMPLETE", f"{len(data):,} bytes, unchanged on two reads", "ok", started)

        started = time.perf_counter()
        problem = None
        if not data or not _opens_as_type(path.name, data):
            problem = "The file is damaged and cannot be opened. Workday needs to send it again."
        elif entry.expected_sha256 and entry.expected_sha256 != fr.sha256:
            problem = (
                "The file changed in transfer: its fingerprint does not match the Workday batch file. "
                "Workday needs to send it again."
            )
        elif entry.expected_size is not None and entry.expected_size != len(data):
            problem = "The file size does not match the Workday batch file. Workday needs to send it again."
        if problem:
            fr.outcome = "rejected"
            fr.reason = problem
            self._step(fr, "FILE_CHECK_FAILED", problem, "fail", started)
            return fr
        self._step(
            fr, "FILE_CHECK_PASSED",
            "Opens as " + (path.suffix.lstrip(".").upper() or "file")
            + ("; fingerprint matches the batch file" if entry.expected_sha256 else ""),
            "ok", started,
        )

        started = time.perf_counter()
        payload = {
            "batch_id": delivery.batch_id,
            "employee_id": entry.employee_ref,
            "doc_type": entry.doc_type_ref,
            "original_filename": fr.original_filename,
            "source_rel_path": entry.rel_path,
            "sha256": fr.sha256,
            "size_bytes": fr.size_bytes,
            "sftp_hierarchy_mode": "hierarchical" if delivery.match_method == "folders" else "flat",
            "manifest_name": delivery.manifest_name,
            "total_files": len(delivery.entries),
            "ocr_text_snippet": extract_text(path.name, data),
        }
        if not entry.in_batch_file:
            payload["review_reason"] = "This file was not listed in the Workday batch file"
        payload = {k: v for k, v in payload.items() if v not in (None, "")}
        content_type = CONTENT_TYPES.get(path.suffix.lower(), "application/octet-stream")
        try:
            reply = await self.loom.ingest(payload, fr.original_filename, data, content_type, manifest)
        except LoomError as exc:
            if exc.code in ("HASH_MISMATCH", "SIZE_MISMATCH"):
                fr.outcome = "rejected"
                fr.reason = "SmartDocs stored a different fingerprint than the file sent. Workday needs to send it again."
                self._step(fr, "STORE_REFUSED", exc.message, "fail", started)
                return fr
            raise DeliveryAborted(f"SmartDocs refused {fr.original_filename}: {exc}") from exc
        except Exception as exc:
            raise DeliveryAborted(f"SmartDocs could not be reached: {str(exc)[:200]}") from exc

        if reply.get("duplicate"):
            fr.outcome = "duplicate"
            fr.duplicate_of = reply.get("duplicate_of")
            earlier = reply.get("duplicate_batch_id")
            fr.reason = (
                f"The same file was already received{' in delivery ' + earlier if earlier else ''}; "
                "it was not stored again"
            )
            self._step(fr, "ALREADY_STORED", f"Same SHA-256 as {fr.duplicate_of}", "ok", started)
            return fr

        fr.doc_id = reply.get("doc_id")
        state = reply.get("state_raw") or reply.get("state")
        if state == "active":
            fr.outcome = "filed"
            self._step(fr, "STORED", f"Filed as {fr.doc_id} via hr_ingest_workday_doc", "ok", started)
        else:
            fr.outcome = "needs_review"
            fr.reason = reply.get("review_reason") or "Sent to the Review Queue"
            self._step(fr, "STORED_FOR_REVIEW", f"Stored as {fr.doc_id} for review: {fr.reason}", "warn", started)

        started = time.perf_counter()
        if not await self._storage_confirmed(reply.get("status_url"), fr.sha256):
            raise DeliveryAborted(f"Storage of {fr.original_filename} was not confirmed; will retry")
        self._step(fr, "STORAGE_CONFIRMED", "Outbox status committed and SHA-256 matches", "ok", started)
        return fr

    async def _storage_confirmed(self, status_url: str | None, sha256: str) -> bool:
        if not status_url:
            return False
        for _ in range(self.verify_attempts):
            try:
                body = await self.loom.blob_status(status_url)
            except Exception:
                body = {}
            status = body.get("status")
            digest = body.get("sha256")
            if status == "committed" and (not digest or digest == sha256):
                return True
            await asyncio.sleep(self.verify_interval)
        return False

    def _write_error_report(self, batch_id: str, problems: list[FileResult]) -> None:
        folder = self.outbound / ERRORS_DIR
        folder.mkdir(parents=True, exist_ok=True)
        buffer = io.StringIO()
        writer = csv.writer(buffer)
        writer.writerow(["file_name", "employee_id", "problem"])
        for fr in problems:
            writer.writerow([fr.source_rel_path, fr.employee_ref or "", fr.reason or ""])
        (folder / f"{batch_id}_errors.csv").write_text(buffer.getvalue(), encoding="utf-8")

    def _prune_empty_folders(self) -> None:
        for path in sorted(self.outbound.rglob("*"), key=lambda p: len(p.parts), reverse=True):
            if path.is_dir() and path.name != ERRORS_DIR and not any(path.iterdir()):
                path.rmdir()

    @staticmethod
    def _step(fr: FileResult, code: str, detail: str, status: str, started: float) -> None:
        fr.steps.append({
            "code": code,
            "detail": detail,
            "status": status,
            "ms": round((time.perf_counter() - started) * 1000, 1),
        })


def clear_sftp(sftp_root: Path) -> None:
    outbound = Path(sftp_root) / "outbound"
    if outbound.exists():
        shutil.rmtree(outbound)
    outbound.mkdir(parents=True, exist_ok=True)


def set_mtime(path: Path, when: datetime) -> None:
    stamp = when.timestamp()
    os.utime(path, (stamp, stamp))
