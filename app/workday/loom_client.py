"""Calls into Loom BE for the Workday collector. Loom stays the system of record."""
from __future__ import annotations

import json

import httpx

from .collector import LoomError


class LoomHttpClient:
    def __init__(self, base_url: str, headers: dict[str, str], timeout: float = 30.0):
        self.base_url = base_url.rstrip("/")
        self.headers = headers
        self.timeout = timeout

    async def _post(self, path: str, **kwargs) -> dict:
        async with httpx.AsyncClient(timeout=self.timeout) as client:
            response = await client.post(f"{self.base_url}{path}", headers=self.headers, **kwargs)
        return self._unwrap(response)

    @staticmethod
    def _unwrap(response: httpx.Response) -> dict:
        try:
            body = response.json()
        except ValueError:
            body = {}
        if response.status_code >= 400 or (isinstance(body, dict) and body.get("success") is False):
            error = body.get("error") if isinstance(body, dict) else None
            error = error if isinstance(error, dict) else {}
            raise LoomError(
                response.status_code,
                str(error.get("code") or "HTTP_ERROR"),
                str(error.get("message") or response.text[:200]),
            )
        if isinstance(body, dict) and "data" in body and isinstance(body["data"], dict):
            return body["data"]
        return body if isinstance(body, dict) else {}

    async def ingest(self, payload: dict, filename: str, data: bytes, content_type: str,
                     manifest: tuple[str, bytes] | None = None) -> dict:
        files = [("document", (filename, data, content_type))]
        if manifest is not None:
            files.append(("manifest", (manifest[0], manifest[1], "text/csv")))
        return await self._post(
            "/api/handlers/hr_ingest_workday_doc",
            data={"payload": json.dumps(payload, ensure_ascii=False)},
            files=files,
        )

    async def blob_status(self, status_url: str) -> dict:
        async with httpx.AsyncClient(timeout=self.timeout) as client:
            response = await client.get(f"{self.base_url}{status_url}", headers=self.headers)
        return self._unwrap(response)

    async def record_delivery(self, payload: dict) -> dict:
        return await self._post("/api/handlers/hr_record_workday_delivery", json=payload)

    async def call(self, handler: str, payload: dict) -> dict:
        return await self._post(f"/api/handlers/{handler}", json=payload)
