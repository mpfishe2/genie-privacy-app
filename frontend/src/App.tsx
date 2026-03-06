import React from "react";
import ChatInterface from "./components/ChatInterface";
import PrivacyBadge from "./components/PrivacyBadge";

const App: React.FC = () => {
  return (
    <div style={styles.layout}>
      {/* Sidebar */}
      <aside style={styles.sidebar}>
        <div style={styles.sidebarHeader}>
          <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
          <h1 style={styles.title}>Genie Privacy</h1>
        </div>

        <div style={styles.badgeContainer}>
          <PrivacyBadge />
        </div>

        <nav style={styles.nav}>
          <div style={styles.navItem}>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            <span>Chat</span>
          </div>
        </nav>

        <div style={styles.sidebarFooter}>
          <p style={styles.footerText}>
            Queries are proxied through a service principal. Data constraints
            are enforced by the Genie space configuration.
          </p>
        </div>
      </aside>

      {/* Main content */}
      <main style={styles.main}>
        <ChatInterface />
      </main>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  layout: {
    display: "flex",
    height: "100vh",
    width: "100vw",
    overflow: "hidden",
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  },
  sidebar: {
    width: "260px",
    minWidth: "260px",
    backgroundColor: "#1B2A4A",
    color: "#ffffff",
    display: "flex",
    flexDirection: "column",
    padding: "24px 16px",
  },
  sidebarHeader: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    marginBottom: "20px",
  },
  title: {
    fontSize: "18px",
    fontWeight: 700,
    margin: 0,
    letterSpacing: "-0.2px",
  },
  badgeContainer: {
    marginBottom: "24px",
  },
  nav: {
    flex: 1,
  },
  navItem: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "10px 12px",
    borderRadius: "8px",
    backgroundColor: "rgba(255, 255, 255, 0.1)",
    fontSize: "14px",
    fontWeight: 500,
    cursor: "pointer",
  },
  sidebarFooter: {
    borderTop: "1px solid rgba(255, 255, 255, 0.1)",
    paddingTop: "16px",
  },
  footerText: {
    fontSize: "11px",
    color: "rgba(255, 255, 255, 0.5)",
    lineHeight: "1.5",
    margin: 0,
  },
  main: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
  },
};

export default App;
