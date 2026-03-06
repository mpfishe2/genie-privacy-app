"""OAuth token minter for Databricks Apps service principal authentication.

In Databricks Apps, the SP credentials are provided via environment variables:
  DATABRICKS_CLIENT_ID
  DATABRICKS_CLIENT_SECRET
  DATABRICKS_HOST

This module mints and caches OAuth tokens using the client_credentials flow.
"""

import os
import threading
from datetime import datetime, timedelta

import httpx


class TokenMinter:
    def __init__(self):
        self.client_id = os.environ.get("DATABRICKS_CLIENT_ID", "")
        self.client_secret = os.environ.get("DATABRICKS_CLIENT_SECRET", "")
        self.host = os.environ.get("DATABRICKS_HOST", "")
        self.token: str | None = None
        self.expiry_time: datetime | None = None
        self.lock = threading.RLock()

    def _refresh_token(self) -> None:
        host = self.host.rstrip("/")
        if not host.startswith("http"):
            host = f"https://{host}"
        url = f"{host}/oidc/v1/token"

        with httpx.Client(timeout=30.0) as client:
            resp = client.post(
                url,
                auth=(self.client_id, self.client_secret),
                data={"grant_type": "client_credentials", "scope": "all-apis"},
            )
            resp.raise_for_status()
            data = resp.json()

        with self.lock:
            self.token = data["access_token"]
            self.expiry_time = datetime.now() + timedelta(minutes=55)

    def get_token(self) -> str:
        with self.lock:
            if (
                not self.token
                or not self.expiry_time
                or datetime.now() + timedelta(minutes=5) >= self.expiry_time
            ):
                self._refresh_token()
            return self.token  # type: ignore[return-value]


# Singleton — falls back to DATABRICKS_TOKEN if no client credentials
def get_token() -> str:
    """Return a valid bearer token, using OAuth if credentials are available."""
    client_id = os.environ.get("DATABRICKS_CLIENT_ID", "")
    client_secret = os.environ.get("DATABRICKS_CLIENT_SECRET", "")

    if client_id and client_secret:
        return _minter.get_token()
    # Fallback to direct token (e.g. local dev)
    return os.environ.get("DATABRICKS_TOKEN", "")


_minter = TokenMinter()
