"""Workday intake test cases.

Offline tests run the collector against a stand-in for Loom BE that follows
the hr_ingest_workday_doc contract. LoomEngineReplayTest runs the same test
deliveries end to end against a real Loom engine when LOOM_BE_URL is set:

    python -m unittest discover -s tests
    LOOM_BE_URL=http://127.0.0.1:8000 python -m unittest tests.test_workday_collector.LoomEngineReplayTest
"""
import asyncio
import hashlib
import os
import tempfile
import unittest
from pathlib import Path

from app.workday.collector import WorkdayCollector
from app.workday.simulated_workday import drop_delivery, load_deliveries, replay_test_deliveries

EMPLOYEES = {
    "HTHK-1001", "HTHK-1002", "HTHK-1003", "HTHK-1004", "HTHK-0089", "HTHK-1044", "HTHK-1108",
    "HTHK-1202", "HTHK-0888", "HTHK-1501", "HTHK-0902", "HTHK-0707", "HTHK-1315",
}
DOC_TYPES = {
    "Employment_Contract", "HKID_Copy", "Performance_Appraisal", "Compensation_Letter", "Onboarding_Package",
    "SFC_Licensed_Rep_Record", "IRD_IR56B_Tax_Return", "Background_Check_Report", "Offer_Letter",
}


class FakeLoom:
    """Follows the Loom handler contract the collector relies on."""

    def __init__(self):
        self.docs: dict[str, dict] = {}
        self.ingests: list[dict] = []
        self.reports: list[dict] = []
        self.uncommitted: set[str] = set()

    async def ingest(self, payload, filename, data, content_type, manifest=None):
        self.ingests.append(dict(payload, filename=filename))
        sha = hashlib.sha256(data).hexdigest()
        assert sha == payload["sha256"], "collector must send the SHA-256 of the bytes it uploads"
        for doc_id, doc in self.docs.items():
            if (doc["batch_id"], doc["path"], doc["sha"]) == (payload["batch_id"], payload["source_rel_path"], sha):
                return {"doc_id": doc_id, "state_raw": doc["state"], "status_url": f"/status/{doc_id}",
                        "review_reason": doc["reason"], "idempotent_hit": True}
        for doc_id, doc in self.docs.items():
            if doc["sha"] == sha:
                return {"duplicate": True, "duplicate_of": doc_id, "duplicate_added_on": "2026-12-01"}
        reason = payload.get("review_reason")
        doc_type = payload.get("doc_type")
        employee = payload.get("employee_id")
        if doc_type and doc_type not in DOC_TYPES:
            reason = reason or f"Document type “{doc_type}” is not recognised"
        if not employee:
            reason = reason or "No employee ID was given for this file"
        elif employee not in EMPLOYEES:
            reason = reason or f"Employee ID {employee} was not found in SmartDocs"
        doc_id = f"DOC-{len(self.docs) + 1:03d}"
        self.docs[doc_id] = {
            "batch_id": payload["batch_id"], "path": payload["source_rel_path"], "sha": sha,
            "state": "pending_review" if reason else "active", "reason": reason,
        }
        return {"doc_id": doc_id, "state_raw": self.docs[doc_id]["state"], "status_url": f"/status/{doc_id}",
                "review_reason": reason}

    async def blob_status(self, status_url):
        doc_id = status_url.rsplit("/", 1)[-1]
        if doc_id in self.uncommitted:
            return {"status": "pending"}
        return {"status": "committed", "sha256": self.docs[doc_id]["sha"]}

    async def record_delivery(self, payload):
        self.reports.append(payload)
        return {"batch_id": payload["batch_id"]}


def run(coro):
    return asyncio.run(coro)


class WorkdayTestDeliveries(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.loom = FakeLoom()
        self.collector = WorkdayCollector(Path(self.tmp.name), self.loom, stability_wait=0.01, verify_interval=0.01,
                                          verify_attempts=3)

    def tearDown(self):
        self.tmp.cleanup()

    def test_every_file_gets_the_expected_outcome(self):
        results = run(replay_test_deliveries(self.collector))
        got = {}
        for delivery in results:
            self.assertTrue(delivery["recorded"], delivery["error"])
            for f in delivery["files"]:
                got[(delivery["batch_id"], f["source_rel_path"])] = f
        checked = 0
        for delivery in load_deliveries():
            batch_id = delivery["id"].replace("_", "-")
            for item in delivery["files"]:
                with self.subTest(case=item["case"], file=item["file"]):
                    result = got[(batch_id, item["file"])]
                    self.assertEqual(result["outcome"], item["expect"]["outcome"])
                    self.assertEqual(result["sftp_action"], item["expect"]["sftp_action"])
                    if "reason_contains" in item["expect"]:
                        self.assertIn(item["expect"]["reason_contains"], result["reason"] or "")
                    checked += 1
        self.assertEqual(checked, len(got))

    def test_workday_folder_holds_only_what_workday_must_resend(self):
        run(replay_test_deliveries(self.collector))
        self.assertEqual(self.collector.waiting_files(), [])
        self.assertEqual(
            self.collector.error_files(),
            ["_errors/WD-20261204-0900/麥志強_薪酬調整通知_2026.pdf", "_errors/WD-20261204-0900_errors.csv"],
        )
        report = (self.collector.outbound / "_errors" / "WD-20261204-0900_errors.csv").read_text(encoding="utf-8")
        self.assertIn("麥志強_薪酬調整通知_2026.pdf", report)
        self.assertIn("曾佩珊_花紅通知函_2026.pdf", report)

    def test_file_names_reach_smartdocs_exactly_as_sent(self):
        run(replay_test_deliveries(self.collector))
        sent = {i["original_filename"] for i in self.loom.ingests}
        self.assertIn("林美玲_SFC持牌代表紀錄_RO_Type1_4.pdf", sent)
        self.assertIn("UNKNOWN_無員工編號_異常檔.pdf", sent)
        self.assertTrue(all(i["filename"] == i["original_filename"] for i in self.loom.ingests))

    def test_folder_names_supply_employee_and_document_type(self):
        run(replay_test_deliveries(self.collector))
        folder_ingests = [i for i in self.loom.ingests if i["batch_id"] == "WD-20261202-1800"]
        self.assertEqual(
            {(i["employee_id"], i["doc_type"]) for i in folder_ingests},
            {("HTHK-1001", "Employment_Contract"), ("HTHK-1108", "Performance_Appraisal")},
        )
        self.assertTrue(all(i["sftp_hierarchy_mode"] == "hierarchical" for i in folder_ingests))

    def test_nothing_is_removed_until_storage_is_confirmed(self):
        first = load_deliveries()[0]
        drop_delivery(first, self.collector.sftp_root)
        waiting_before = self.collector.waiting_files()
        original_ingest = self.loom.ingest

        async def ingest_but_hold_first(*args, **kwargs):
            reply = await original_ingest(*args, **kwargs)
            if reply.get("doc_id") == "DOC-001" and not reply.get("idempotent_hit"):
                self.loom.uncommitted.add("DOC-001")
            return reply

        self.loom.ingest = ingest_but_hold_first
        results = run(self.collector.check_once())
        self.assertIn("not confirmed", results[0].error)
        self.assertFalse(results[0].recorded)
        self.assertEqual(self.collector.waiting_files(), waiting_before)
        self.assertEqual(self.loom.reports, [])

        self.loom.uncommitted.clear()
        results = run(self.collector.check_once())
        self.assertTrue(results[0].recorded)
        self.assertEqual(self.collector.waiting_files(), [])
        self.assertEqual(len(self.loom.docs), 4, "the retry must reuse the stored document, not add another")

    def test_file_still_being_written_waits_for_the_next_check(self):
        outbound = self.collector.outbound
        outbound.mkdir(parents=True, exist_ok=True)
        (outbound / "陳大文_僱傭合約_2026.pdf.filepart").write_bytes(b"%PDF-1.7 partial")
        self.assertEqual(run(self.collector.check_once()), [])
        self.assertEqual(self.collector.waiting_files(), ["陳大文_僱傭合約_2026.pdf.filepart"])
        self.assertEqual(self.loom.ingests, [])

    def test_delivery_that_is_still_growing_is_not_touched(self):
        drop_delivery(load_deliveries()[0], self.collector.sftp_root)

        async def growing(delivery):
            return True

        self.collector._still_arriving = growing
        self.assertEqual(run(self.collector.check_once()), [])
        self.assertEqual(len(self.collector.waiting_files()), 5)
        self.assertEqual(self.loom.ingests, [])

    def test_checking_again_changes_nothing(self):
        run(replay_test_deliveries(self.collector))
        ingests = len(self.loom.ingests)
        self.assertEqual(run(self.collector.check_once()), [])
        self.assertEqual(len(self.loom.ingests), ingests)
        self.assertEqual(self.collector.last_check_summary, "No new files")


@unittest.skipUnless(os.environ.get("LOOM_BE_URL"), "set LOOM_BE_URL to run against a Loom engine")
class LoomEngineReplayTest(unittest.TestCase):
    def test_replay_against_loom_engine(self):
        from app.workday.loom_client import LoomHttpClient

        loom = LoomHttpClient(os.environ["LOOM_BE_URL"], {"X-Debug-Subject": os.environ.get("LOOM_SUBJECT", "huatai_admin")})
        with tempfile.TemporaryDirectory() as tmp:
            collector = WorkdayCollector(Path(tmp), loom, stability_wait=0.05)

            async def scenario():
                await loom.call("hr_seed_demo_data", {"reset": True})
                await replay_test_deliveries(collector)
                return await loom.call("hr_workday_file_list", {"pageNum": 1, "pageSize": 100})

            listing = run(scenario())
        got = {(f["batch_id"], f["source_rel_path"]): f for f in listing["items"]}
        for delivery in load_deliveries():
            for item in delivery["files"]:
                with self.subTest(case=item["case"], file=item["file"]):
                    row = got[(delivery["id"].replace("_", "-"), item["file"])]
                    self.assertEqual(row["outcome"], item["expect"]["outcome"])
                    self.assertEqual(row["sftp_action"], item["expect"]["sftp_action"])


if __name__ == "__main__":
    unittest.main()
