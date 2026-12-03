# Huatai SmartDocs — Next-Door Workbench + External Source Sidecar

Direction 3 demo for Huatai Financial Holdings (HK): Loom BE stays system-of-record; this service is both the External Source sidecar (`ht-ingest-worker` + `ht-doc-processor` patterns) and the Next-Door split-screen review/search workbench (`ht-smartdocs-panel`, NGO_AI `confirm_gate` pattern). 100% MIT/Apache-2.0 stack. No PyMuPDF/AGPL.

## Run
```bash
cd frontend && npm install && npm run build && cd ..
pip install -r requirements.txt
uvicorn app.main:app --port 8080   # http://localhost:8080
```
Docker / Railway: `Dockerfile` + `railway.json` included; healthcheck `/healthz`.

## Env
| Var | Purpose |
|---|---|
| `LOOM_BE_URL` | Loom BE internal/public URL. Unset/unreachable → local state + sync queue (demo never fails) |
| `EXTERNAL_SOURCE_KEY` | Shared key placeholder for Loom `http_service` connector |

## Features
1. **Workday SFTP** — Flat vs Hierarchical toggle (Sherman 22 May dual pricing: one recursive flag), live 6-step state machine: STABILITY_WAIT → MANIFEST_PARSE (UTF-8 陳大文_僱傭合約_2026.pdf → ASCII key) → LOOM_HANDLER_POST (idempotency key) → OUTBOX_COMMITTED_POLL (committed+SHA-256, *not* HTTP 200) → SFTP_SAFE_DELETE → QUARANTINE_ISOLATION. Corrupt-file injection included.
2. **Migration** — 68.9 GB / 94,561 files / 4,978 folders; **real DuckDB** FULL OUTER JOIN 3-way reconciliation with SQL + ms timing; concurrency 4 vs asyncpg pool 15, backpressure ≤500 pending.
3. **P-File workbench** — 40pp booklet, 44 duplex images, 4 blank backs (<0.2% density), ~15 docs, merge/split, RapidOCR confidence (<0.85 pending), `confirm_gate` → `POST /api/handlers/hr_confirm_pfile_split`.
4. **Search** — SQLite FTS5 (Meilisearch CE pattern), TC/SC/EN, 2-step permission trim (candidates → L2 dept filter → snippets).

## Endpoints
`GET /healthz` · `GET /api/overview` · `POST /api/workday/run` · `GET /api/migration/inventory` · `POST /api/reconcile/run` · `GET /api/pfile/booklet` · `POST /api/pfile/confirm` · `GET /api/search?q=&viewer_dept=` · `GET /api/loom/status` · `GET /api/governance` · `GET|POST /ext/ocr-split` · `GET|POST /ext/reconcile` · `GET /api/fs/hr_fs/documents/status` · `POST /api/handlers/hr_ingest_workday_doc|hr_confirm_sftp_delete|hr_confirm_pfile_split`
