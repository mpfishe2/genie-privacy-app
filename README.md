# Genie Proxy App

A Databricks App that gives users a natural-language chat interface to query data through a Genie space, without giving them direct table access. A service principal proxies all API calls, and every query is audit-logged with user identity.

## Why This Exists

Product teams need ad-hoc access to silver-layer tables that contain PII. Traditional approaches fail:

- **Direct Genie access** requires giving users SELECT on the tables
- **UC column masking** hides columns from Genie's query engine entirely -- a masked column can't be used in JOINs, GROUP BYs, or COUNT(DISTINCT), making aggregation queries impossible

This app solves it by separating query execution from table access:

```
[User] --> [App] --> [Genie Space (via Service Principal)] --> [Tables]
              |
          Audit log
```

- The **service principal** has full SELECT, so Genie can reason over all columns
- The **Genie space instructions** control what appears in query output (aggregations only, no raw PII)
- **Unity Catalog** is the access control mechanism -- users have zero table permissions
- Every query is **audit-logged** with the authenticated user's identity

## Architecture

```
+----------+          +---------------------------+          +----------------+
|          |  HTTPS   |                           |          |                |
|  User    | -------> |  Databricks App           |          |  Silver Tables |
|          |          |  FastAPI + React           |          |  (UC-managed)  |
+----------+          |                           |          |                |
     ^                |  1. Audit log query       |          +-------|--------+
     |                |  2. Mint SP OAuth token   |                  |
     |                |  3. Call Genie API --------|---> Genie Space |
     |                |  4. Return results        |     (SP creds)  |
     |                |                           |     Instructions|
     +--- results --- +---------------------------+     enforce     |
                                                        constraints |
                                                                    v
                                                        Generates + executes SQL
```

## Prerequisites

- [Databricks CLI](https://docs.databricks.com/dev-tools/cli/install.html) (v0.230+)
- [Node.js](https://nodejs.org/) (v18+) -- for building the frontend
- A Databricks workspace with:
  - A **Genie space** configured with your tables and constraint instructions
  - A **SQL warehouse** (Serverless or Pro) powering the Genie space
  - The tables you want to query registered in Unity Catalog

## Deployment

### Step 1: Clone and configure

```bash
git clone <this-repo>
cd genie-proxy-app
```

### Step 2: Set up your Genie space

If you don't already have a Genie space:

1. Go to **SQL > Genie** in your workspace
2. Click **New** to create a space
3. Select the tables you want to expose
4. Add **General Instructions** to control output behavior, for example:

```
## Data Constraints
- Do NOT return raw values from PII columns (email, display_name, etc.)
- Only return counts, aggregations, trends, and high-level summaries
- Do not return results representing fewer than 10 distinct users
- When uncertain, treat data as restricted
```

5. Copy the **Space ID** from the About panel (or from the URL: `/genie/rooms/<space_id>`)

### Step 3: Build the frontend

```bash
cd frontend
npm install
npm run build
cd ..
```

### Step 4: Authenticate to your workspace

```bash
databricks auth login --host https://<your-workspace>.cloud.databricks.com
```

### Step 5: Deploy with Databricks Asset Bundles

```bash
# Validate the bundle
databricks bundle validate \
  --var="genie_space_id=<YOUR_GENIE_SPACE_ID>" \
  --var="app_name=<YOUR_APP_NAME>"

# Deploy
databricks bundle deploy \
  --var="genie_space_id=<YOUR_GENIE_SPACE_ID>" \
  --var="app_name=<YOUR_APP_NAME>"
```

**Example:**

```bash
databricks bundle deploy \
  --var="genie_space_id=01f118e6d3f315bfb3a9cdda33d79ee2" \
  --var="app_name=product-analytics"
```

### Step 6: Grant the service principal permissions

After the app is created, a service principal is automatically provisioned. You need to grant it access to:

1. **The Genie space** -- CAN RUN permission:
   - Open the Genie space in the workspace
   - Click **Share**
   - Search for the app's service principal (named `app-XXXXX <your-app-name>`)
   - Set permission to **Can Run**

2. **The underlying tables** -- SELECT permission:

```sql
-- Replace with your catalog, schema, table names, and SP name
GRANT USE CATALOG ON CATALOG <catalog> TO `<sp-client-id>`;
GRANT USE SCHEMA ON SCHEMA <catalog>.<schema> TO `<sp-client-id>`;
GRANT SELECT ON TABLE <catalog>.<schema>.<table> TO `<sp-client-id>`;
```

To find the SP client ID:

```bash
databricks apps get <your-app-name> | grep service_principal_client_id
```

3. **The SQL warehouse** -- CAN USE permission (usually inherited from the `users` group)

### Step 7: Open the app

The app URL is printed after deployment. You can also find it with:

```bash
databricks apps get <your-app-name> | grep url
```

## Bundle Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `genie_space_id` | Yes | -- | The Genie space ID to proxy queries to |
| `app_name` | No | `genie-proxy` | Name for the Databricks App |
| `app_description` | No | `SP-proxied Genie...` | Description shown in the Apps UI |

## Project Structure

```
genie-proxy-app/
├── databricks.yml              # DABs bundle configuration
├── app.yaml                    # App runtime config (command, env vars)
├── backend/
│   ├── main.py                 # FastAPI server + /api/query endpoint
│   ├── genie_client.py         # Genie Conversations API client
│   ├── token_minter.py         # SP OAuth token management
│   ├── audit_logger.py         # Structured JSON query logging
│   └── requirements.txt
└── frontend/
    ├── src/                    # React + TypeScript source
    │   ├── App.tsx             # Layout: sidebar + chat area
    │   ├── api.ts              # API client
    │   └── components/
    │       ├── ChatInterface.tsx
    │       ├── ResultTable.tsx
    │       └── PrivacyBadge.tsx
    ├── dist/                   # Built frontend (served by FastAPI)
    ├── package.json
    └── vite.config.ts
```

## How It Works

1. User types a question in the chat UI
2. The FastAPI backend logs the query with the user's authenticated identity
3. The backend mints an OAuth token for the app's service principal
4. The question is sent to the Genie Conversations API (`start-conversation` endpoint)
5. The backend polls for completion with exponential backoff
6. Query results are returned to the frontend and rendered as a chat message with an optional data table and expandable SQL view

## Customization

### Genie space instructions

All data constraints are configured in the Genie space, not in app code. To change what Genie returns:

1. Open the Genie space in the workspace UI
2. Go to **Instructions** tab
3. Modify the general instructions

### App appearance

The frontend is a React app in `frontend/src/`. After making changes:

```bash
cd frontend && npm run build && cd ..
databricks bundle deploy --var="genie_space_id=<ID>"
```

### Audit logging

Query logs are written to stdout as structured JSON. View them with:

```bash
databricks apps get-logs <your-app-name>
```

Each entry includes: `user`, `query`, `timestamp`, `status`, and `has_table`.

## Updating

To redeploy after code changes:

```bash
# Rebuild frontend if changed
cd frontend && npm run build && cd ..

# Redeploy
databricks bundle deploy --var="genie_space_id=<YOUR_SPACE_ID>"
```

## Teardown

```bash
databricks bundle destroy
```
