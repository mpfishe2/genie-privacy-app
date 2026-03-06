"""Structured JSON audit logger for OBO identity tracking."""

import json
import logging
import sys
from datetime import datetime, timezone

logger = logging.getLogger("audit")
logger.setLevel(logging.INFO)

handler = logging.StreamHandler(sys.stdout)
handler.setLevel(logging.INFO)
logger.addHandler(handler)


def log(user: str, query: str, status: str = "submitted") -> None:
    """Log a structured audit entry for a user query."""
    entry = {
        "event": "genie_query",
        "user": user,
        "query": query,
        "status": status,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    logger.info(json.dumps(entry))


def log_response(user: str, query: str, status: str = "completed", has_table: bool = False) -> None:
    """Log a structured audit entry for a completed query response."""
    entry = {
        "event": "genie_response",
        "user": user,
        "query": query,
        "status": status,
        "has_table": has_table,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    logger.info(json.dumps(entry))
