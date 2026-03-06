"""FastAPI entry point for the Genie Privacy App.

Serves the React frontend and exposes /api/query for SP-proxied Genie calls.
Privacy constraints are enforced by the Genie space configuration.
"""

import os
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from backend import audit_logger, genie_client

app = FastAPI(title="Genie Privacy App")

GENIE_SPACE_ID = os.environ.get("GENIE_SPACE_ID", "PLACEHOLDER")


# ---------------------------------------------------------------------------
# Request / Response models
# ---------------------------------------------------------------------------


class QueryRequest(BaseModel):
    question: str


class QueryResponse(BaseModel):
    response: str
    table: dict | None = None
    sql: str | None = None


# ---------------------------------------------------------------------------
# API routes
# ---------------------------------------------------------------------------


@app.get("/api/health")
async def health():
    return {"status": "healthy"}


@app.post("/api/query", response_model=QueryResponse)
async def query(request: QueryRequest, req: Request):
    """Accept a natural-language question, proxy it through Genie via the
    service principal, and return the result."""

    user = req.headers.get(
        "x-forwarded-user",
        os.environ.get("DATABRICKS_USER_NAME", "unknown"),
    )

    audit_logger.log(user=user, query=request.question)

    try:
        result = await genie_client.ask(space_id=GENIE_SPACE_ID, question=request.question)
    except TimeoutError as exc:
        audit_logger.log_response(user=user, query=request.question, status="timeout")
        raise HTTPException(status_code=504, detail=str(exc))
    except Exception as exc:
        audit_logger.log_response(user=user, query=request.question, status="error")
        raise HTTPException(status_code=502, detail=f"Genie API error: {exc}")

    audit_logger.log_response(
        user=user,
        query=request.question,
        status="completed",
        has_table=result["table"] is not None,
    )

    return QueryResponse(
        response=result["text"],
        table=result["table"],
        sql=result["sql"],
    )


# ---------------------------------------------------------------------------
# Serve React frontend (static files from frontend/dist)
# ---------------------------------------------------------------------------

FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend" / "dist"

if FRONTEND_DIR.is_dir():
    # Serve static assets (JS, CSS, images) under /assets
    assets_dir = FRONTEND_DIR / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    # Catch-all: serve index.html for any non-API route (SPA client-side routing)
    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        # Never intercept API routes
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not found")
        # Serve actual files if they exist (e.g. favicon.ico)
        file_path = FRONTEND_DIR / full_path
        if full_path and file_path.is_file():
            return FileResponse(str(file_path))
        return FileResponse(str(FRONTEND_DIR / "index.html"))
