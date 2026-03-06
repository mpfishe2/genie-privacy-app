"""Genie Conversations API wrapper.

Uses the start-conversation endpoint and attachment-based query result
fetching, matching the official Genie API patterns.
"""

import asyncio
import os
from typing import Any

import httpx

from backend.token_minter import get_token


def _get_headers() -> dict[str, str]:
    """Build auth headers using OAuth token minter."""
    token = get_token()
    return {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }


def _get_host() -> str:
    """Return the workspace URL with https:// prefix."""
    host = os.environ.get("DATABRICKS_HOST", "")
    if host and not host.startswith("http"):
        host = f"https://{host}"
    return host.rstrip("/")


async def ask(space_id: str, question: str) -> dict[str, Any]:
    """Run the full Genie query flow and return structured results.

    Uses the start-conversation endpoint which combines conversation creation
    and first message in one call.

    Returns a dict with keys:
        text  - The natural-language description from Genie (may be empty)
        table - {"columns": [...], "rows": [[...], ...]} or None
        sql   - The generated SQL string, or None
    """
    host = _get_host()
    headers = _get_headers()
    base = f"{host}/api/2.0/genie/spaces/{space_id}"

    async with httpx.AsyncClient(timeout=httpx.Timeout(30.0)) as client:
        # 1. Start a new conversation with the question
        resp = await client.post(
            f"{base}/start-conversation",
            headers=headers,
            json={"content": question},
        )
        resp.raise_for_status()
        data = resp.json()
        conversation_id = data.get("conversation_id")
        message_id = data.get("message_id")

        # 2. Poll until the message status is COMPLETED (or terminal)
        delay = 2.0
        max_delay = 10.0
        elapsed = 0.0
        timeout_seconds = 300.0

        while True:
            if elapsed >= timeout_seconds:
                raise TimeoutError(
                    f"Genie query timed out after {timeout_seconds}s"
                )
            await asyncio.sleep(delay)
            elapsed += delay

            resp = await client.get(
                f"{base}/conversations/{conversation_id}/messages/{message_id}",
                headers=headers,
            )
            resp.raise_for_status()
            message_payload = resp.json()
            status = message_payload.get("status", "PENDING")

            if status in ("COMPLETED", "FAILED", "ERROR"):
                break

            delay = min(delay * 1.5, max_delay)

        if status != "COMPLETED":
            error_msg = message_payload.get("error", {}).get("message", "Unknown error")
            raise RuntimeError(f"Genie query failed with status {status}: {error_msg}")

        # 3. Extract text description, SQL, and query results from attachments
        text_description = ""
        generated_sql = None
        table_data = None

        attachments = message_payload.get("attachments", [])
        for attachment in attachments:
            attachment_id = attachment.get("attachment_id")

            # Text attachment
            if "text" in attachment and "content" in attachment["text"]:
                text_description = attachment["text"]["content"]

            # Query attachment - extract SQL and fetch results
            elif "query" in attachment:
                generated_sql = attachment.get("query", {}).get("query", "")

                if attachment_id:
                    try:
                        resp = await client.get(
                            f"{base}/conversations/{conversation_id}/messages/{message_id}/attachments/{attachment_id}/query-result",
                            headers=headers,
                        )
                        if resp.status_code == 200:
                            result = resp.json()
                            stmt = result.get("statement_response", {})
                            schema = stmt.get("manifest", {}).get("schema", {})
                            columns = [
                                col.get("name", f"col_{i}")
                                for i, col in enumerate(schema.get("columns", []))
                            ]
                            rows = stmt.get("result", {}).get("data_array", [])
                            table_data = {"columns": columns, "rows": rows}
                    except httpx.HTTPError:
                        pass

        # If no text from attachments, check top-level content
        if not text_description and "content" in message_payload:
            text_description = message_payload["content"]

        return {
            "text": text_description,
            "table": table_data,
            "sql": generated_sql,
        }
