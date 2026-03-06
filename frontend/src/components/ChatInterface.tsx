import React, { useState, useRef, useEffect } from "react";
import { sendQuery, type QueryResponse } from "../api";
import ResultTable from "./ResultTable";

interface Message {
  id: number;
  role: "user" | "assistant";
  text: string;
  table?: QueryResponse["table"];
  sql?: string | null;
  error?: boolean;
}

const ChatInterface: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  let nextId = useRef(0);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const handleSend = async () => {
    const question = input.trim();
    if (!question || loading) return;

    const userMsg: Message = {
      id: nextId.current++,
      role: "user",
      text: question,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const data = await sendQuery(question);
      const assistantMsg: Message = {
        id: nextId.current++,
        role: "assistant",
        text: data.response || "Query completed.",
        table: data.table,
        sql: data.sql,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: any) {
      const errorMsg: Message = {
        id: nextId.current++,
        role: "assistant",
        text: err.message || "An error occurred.",
        error: true,
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div style={styles.container}>
      {/* Messages area */}
      <div style={styles.messagesArea}>
        {messages.length === 0 && !loading && (
          <div style={styles.emptyState}>
            <svg
              width="48"
              height="48"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#94a3b8"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            <h3 style={{ color: "#475569", margin: "12px 0 4px" }}>
              Ask a question
            </h3>
            <p style={{ color: "#94a3b8", fontSize: "14px", margin: 0 }}>
              Query your data using natural language. Privacy guardrails are
              active.
            </p>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            style={{
              ...styles.messageRow,
              justifyContent: msg.role === "user" ? "flex-end" : "flex-start",
            }}
          >
            <div
              style={
                msg.role === "user"
                  ? styles.userBubble
                  : msg.error
                    ? styles.errorBubble
                    : styles.assistantBubble
              }
            >
              <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{msg.text}</p>

              {msg.table && <ResultTable data={msg.table} />}

              {msg.sql && (
                <details style={{ marginTop: "8px" }}>
                  <summary
                    style={{
                      cursor: "pointer",
                      fontSize: "12px",
                      color: "#64748b",
                    }}
                  >
                    View generated SQL
                  </summary>
                  <pre style={styles.sqlBlock}>{msg.sql}</pre>
                </details>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div style={{ ...styles.messageRow, justifyContent: "flex-start" }}>
            <div style={styles.assistantBubble}>
              <div style={styles.spinner}>
                <div style={styles.dot} />
                <div style={{ ...styles.dot, animationDelay: "0.2s" }} />
                <div style={{ ...styles.dot, animationDelay: "0.4s" }} />
              </div>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Input bar */}
      <div style={styles.inputBar}>
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask a question about your data..."
          style={styles.input}
          disabled={loading}
        />
        <button
          onClick={handleSend}
          disabled={loading || !input.trim()}
          style={{
            ...styles.sendButton,
            opacity: loading || !input.trim() ? 0.5 : 1,
          }}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="22" y1="2" x2="11" y2="13" />
            <polygon points="22 2 15 22 11 13 2 9 22 2" />
          </svg>
        </button>
      </div>

      {/* Spinner keyframes injected once */}
      <style>{`
        @keyframes dotPulse {
          0%, 80%, 100% { opacity: 0.3; transform: scale(0.8); }
          40% { opacity: 1; transform: scale(1); }
        }
      `}</style>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: "flex",
    flexDirection: "column",
    height: "100%",
    backgroundColor: "#ffffff",
  },
  messagesArea: {
    flex: 1,
    overflowY: "auto",
    padding: "24px",
  },
  emptyState: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    height: "100%",
    textAlign: "center",
  },
  messageRow: {
    display: "flex",
    marginBottom: "16px",
  },
  userBubble: {
    maxWidth: "70%",
    padding: "12px 16px",
    borderRadius: "16px 16px 4px 16px",
    backgroundColor: "#3b82f6",
    color: "#ffffff",
    fontSize: "14px",
    lineHeight: "1.5",
  },
  assistantBubble: {
    maxWidth: "80%",
    padding: "12px 16px",
    borderRadius: "16px 16px 16px 4px",
    backgroundColor: "#f1f5f9",
    color: "#1e293b",
    fontSize: "14px",
    lineHeight: "1.5",
  },
  errorBubble: {
    maxWidth: "80%",
    padding: "12px 16px",
    borderRadius: "16px 16px 16px 4px",
    backgroundColor: "#fef2f2",
    color: "#991b1b",
    fontSize: "14px",
    lineHeight: "1.5",
    border: "1px solid #fecaca",
  },
  sqlBlock: {
    marginTop: "6px",
    padding: "10px",
    backgroundColor: "#1e293b",
    color: "#e2e8f0",
    borderRadius: "6px",
    fontSize: "12px",
    overflowX: "auto" as const,
    whiteSpace: "pre-wrap" as const,
  },
  inputBar: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "16px 24px",
    borderTop: "1px solid #e2e8f0",
    backgroundColor: "#ffffff",
  },
  input: {
    flex: 1,
    padding: "12px 16px",
    border: "1px solid #cbd5e1",
    borderRadius: "24px",
    fontSize: "14px",
    outline: "none",
    backgroundColor: "#f8fafc",
    color: "#1e293b",
  },
  sendButton: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    width: "42px",
    height: "42px",
    borderRadius: "50%",
    border: "none",
    backgroundColor: "#3b82f6",
    color: "#ffffff",
    cursor: "pointer",
    flexShrink: 0,
  },
  spinner: {
    display: "flex",
    gap: "6px",
    alignItems: "center",
    padding: "4px 0",
  },
  dot: {
    width: "8px",
    height: "8px",
    borderRadius: "50%",
    backgroundColor: "#94a3b8",
    animation: "dotPulse 1.4s infinite ease-in-out both",
  },
};

export default ChatInterface;
