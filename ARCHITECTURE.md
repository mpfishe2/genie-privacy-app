# Architecture

## The Problem

Product managers need to ask ad-hoc questions against silver-layer tables that contain PII (emails, names). The customer's data is already masked in the raw tables, and their privacy team is fine with Genie space instructions as the constraint mechanism. They need the app layer as the means by which users access Genie via a service principal, so that:

1. Users never get direct SELECT on the underlying tables
2. The Genie space configuration enforces data constraints (aggregation rules, restricted columns, minimum thresholds)
3. Every query is audited with user identity

## End-to-End Flow

```
  +----------+          +-------------------------------------------+          +------------------+
  |          |  HTTPS   |                                           |          |                  |
  |  PM User | -------> |  Databricks App                           |          |  Unity Catalog   |
  |  (Browser)|         |                                           |          |                  |
  |          |          |  React Frontend                           |          |  Silver Tables:  |
  +----------+          |  - Chat interface                        |          |  - product_events|
       ^                |  - Result table rendering                 |          |  - user_info     |
       |                |                                           |          |                  |
       |                +-------------------|-----------------------+          +--------|---------+
       |                                    |                                           |
       |                                    | POST /api/query                           |
       |                                    | {question: "..."}                         |
       |                                    v                                           |
       |                +-------------------------------------------+                   |
       |                |                                           |                   |
       |                |  FastAPI Backend                          |                   |
       |                |                                           |                   |
       |                |  1. Audit log (user + query + timestamp)  |                   |
       |                |  2. Mint SP OAuth token                   |                   |
       |                |  3. Call Genie API as SP -----------------|---+               |
       |                |  4. Return results to frontend            |   |               |
       |                |                                           |   |               |
       |                +-------------------------------------------+   |               |
       |                                    ^                           |               |
       |                                    |                           v               |
       |                                    |               +-----------|-----------+   |
       |                                    |               |                       |   |
       |                                    |               |  Genie Space          |   |
       |                                    |               |  (SP credentials)     |   |
       |                                    |               |                       |   |
       |                                    |               |  Space Instructions   |   |
       |                                    |               |  - No raw PII output  |   |
       |                                    |               |  - Aggregations only  |   |
       |                                    |               |  - Min 10 users rule  |   |
       |                                    |               |  - Column restrictions |   |
       |                                    |               |                       |   |
       |                                    |               |  Generates SQL -------|---+
       |                                    |               |  Executes as SP       | SELECT
       |                   response text    |               |  Returns results      |
       |                   + query results  |               |                       |
       |                                    |               +-----------------------+
       |                                    |
       +--- User sees results in chat UI ---+
```

## Request Lifecycle

```
User types: "How many users tried each feature?"
    |
    v
[1] Frontend sends POST /api/query {question: "How many users tried each feature?"}
    |
    v
[2] FastAPI backend receives request
    |-- Extracts user identity from DATABRICKS_USER_NAME / x-forwarded-user header
    |-- Writes audit log: {"event":"genie_query", "user":"pm@company.com", "query":"..."}
    |
    v
[3] Token Minter provides SP OAuth token
    |-- Checks cached token expiry (refreshes if <5 min remaining)
    |-- POST https://workspace/oidc/v1/token (client_credentials grant)
    |-- Returns Bearer token for SP
    |
    v
[4] Genie API call (as Service Principal)
    |-- POST /api/2.0/genie/spaces/{id}/start-conversation
    |   Body: {"content": "How many users tried each feature?"}
    |   Returns: conversation_id, message_id
    |
    v
[5] Poll for completion (exponential backoff: 2s, 3s, 4.5s, 6.75s, 10s...)
    |-- GET /api/2.0/genie/spaces/{id}/conversations/{cid}/messages/{mid}
    |-- Checks status: PENDING -> EXECUTING_QUERY -> COMPLETED
    |-- Timeout: 300 seconds
    |
    v
[6] Genie returns completed message with attachments
    |-- Text attachment: natural language summary
    |-- Query attachment: generated SQL
    |-- Fetch query results via attachment endpoint
    |
    v
[7] Backend returns response to frontend
    |-- {response: "text", table: {columns: [...], rows: [...]}, sql: "SELECT..."}
    |-- Writes audit log: {"event":"genie_response", "status":"completed", "has_table":true}
    |
    v
[8] Frontend renders result
    |-- Displays response text in assistant bubble
    |-- Renders result table with all columns
    |-- Shows expandable "View generated SQL" section
    |
    v
User sees: "ai_assistant: 9, dashboard_view: 8, workflow_builder: 7..."
```

## How Constraints Are Enforced

The Genie space configuration is the constraint mechanism. The space owner configures:

- **General instructions**: Rules like "never include email or display_name in SELECT", "only return aggregations", "minimum 10 distinct users per result"
- **Table/column descriptions**: Mark which columns are restricted and how they should be used
- **Sample queries**: Guide Genie toward safe query patterns

These instructions shape the SQL that Genie generates. The app does not add any additional privacy logic — it trusts the Genie space configuration and the customer's existing data masking.

## Access Control Model

```
+-------------------+     +-------------------+     +-------------------+
|                   |     |                   |     |                   |
|  PM User          |     |  Service          |     |  Data Team /      |
|                   |     |  Principal        |     |  Admins           |
|  Has access to:   |     |  Has access to:   |     |  Has access to:   |
|  - Gold tables    |     |  - Silver tables  |     |  - Everything     |
|    (masked)       |     |    (full SELECT)  |     |                   |
|  - Databricks App |     |  - Genie space    |     |                   |
|                   |     |    (CAN RUN)      |     |                   |
|  NO access to:    |     |  - SQL warehouse  |     |                   |
|  - Silver tables  |     |    (CAN USE)      |     |                   |
|  - Genie space    |     |                   |     |                   |
|    (directly)     |     |                   |     |                   |
|                   |     |                   |     |                   |
+-------------------+     +-------------------+     +-------------------+
        |                         |
        |  Uses app               |  Proxies queries
        +--------> APP ---------->+
                   |
                   |  Logs all queries with user identity
                   v
              Results returned to user
```

## Why Not Just UC Column Masking + Direct Genie?

UC column masking is binary. If you mask `email` for the PM group, Genie can't read that column at all — it can't use it in JOINs, GROUP BYs, or COUNT(DISTINCT). The mask doesn't distinguish between "return this value to the user" and "use this value internally for aggregation."

The SP proxy pattern solves this: the SP has full SELECT (no masking), so Genie can reason over all columns. The Genie space instructions control what appears in the output.

## Component Reference

| Component | File | Purpose |
|-----------|------|---------|
| FastAPI server | `backend/main.py` | Routes, SPA serving, query orchestration |
| Genie client | `backend/genie_client.py` | start-conversation, poll, fetch results |
| Token minter | `backend/token_minter.py` | SP OAuth client_credentials flow |
| Audit logger | `backend/audit_logger.py` | Structured JSON query logging |
| Chat UI | `frontend/src/components/ChatInterface.tsx` | Message history, input, loading states |
| Result table | `frontend/src/components/ResultTable.tsx` | Table rendering |
| Privacy badge | `frontend/src/components/PrivacyBadge.tsx` | Visual indicator of SP-proxied access |
| API client | `frontend/src/api.ts` | POST /api/query wrapper |
| App config | `app.yaml` | Command, env vars, genie-space resource |
