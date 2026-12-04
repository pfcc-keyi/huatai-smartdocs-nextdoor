"""The Workday side of the test deliveries: writes what Workday would put on SFTP.

There is no real Workday or SFTP server in this environment. Each delivery in
test_deliveries/deliveries.json is written into the simulated SFTP folder with
its file times set to the delivery time, then the normal collector picks it up.
"""
from __future__ import annotations

import csv
import hashlib
import io
import json
from datetime import datetime
from pathlib import Path

from .collector import WorkdayCollector, clear_sftp, set_mtime

APP_DIR = Path(__file__).resolve().parent.parent
CASES_FILE = Path(__file__).parent / "test_deliveries" / "deliveries.json"


def load_deliveries() -> list[dict]:
    return json.loads(CASES_FILE.read_text(encoding="utf-8"))["deliveries"]


def drop_delivery(delivery: dict, sftp_root: Path) -> None:
    outbound = Path(sftp_root) / "outbound"
    outbound.mkdir(parents=True, exist_ok=True)
    when = datetime.fromisoformat(delivery["received_at"])
    written: list[Path] = []
    rows = []
    for item in delivery["files"]:
        data = (APP_DIR / item["source"]).read_bytes()
        if item.get("in_batch_file", True):
            rows.append({
                "file_name": item["file"],
                "employee_id": item.get("employee_id", ""),
                "doc_type": item.get("doc_type", ""),
                "sha256": hashlib.sha256(data).hexdigest(),
                "size_bytes": str(len(data)),
            })
        if item.get("deliver", True) is False:
            continue
        if item.get("damage") == "truncate":
            data = data[: len(data) // 2]
        target = outbound / item["file"]
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        written.append(target)
    if delivery["layout"] == "batch_file":
        buffer = io.StringIO()
        writer = csv.DictWriter(buffer, fieldnames=["file_name", "employee_id", "doc_type", "sha256", "size_bytes"])
        writer.writeheader()
        writer.writerows(rows)
        batch_file = outbound / f"manifest_{delivery['id']}.csv"
        batch_file.write_text(buffer.getvalue(), encoding="utf-8")
        written.append(batch_file)
    for path in written:
        set_mtime(path, when)


async def replay_test_deliveries(collector: WorkdayCollector) -> list[dict]:
    """Empty the SFTP folder, then deliver and collect each test delivery in order."""
    clear_sftp(collector.sftp_root)
    collector.log = []
    results = []
    usual_wait = collector.stability_wait
    collector.stability_wait = min(usual_wait, 0.2)
    try:
        for delivery in load_deliveries():
            drop_delivery(delivery, collector.sftp_root)
            for result in await collector.check_once():
                results.append(result.as_dict())
    finally:
        collector.stability_wait = usual_wait
    return results
