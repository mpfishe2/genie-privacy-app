export interface TableData {
  columns: string[];
  rows: string[][];
}

export interface QueryResponse {
  response: string;
  table: TableData | null;
  sql: string | null;
}

export async function sendQuery(question: string): Promise<QueryResponse> {
  const res = await fetch("/api/query", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(error.detail || `Request failed (${res.status})`);
  }

  return res.json();
}
