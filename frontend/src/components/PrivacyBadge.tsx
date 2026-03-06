import React from "react";

const PrivacyBadge: React.FC = () => {
  return (
    <div style={styles.badge}>
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ flexShrink: 0 }}
      >
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      </svg>
      <span>Privacy-Protected</span>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  badge: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    backgroundColor: "rgba(74, 222, 128, 0.15)",
    color: "#4ade80",
    padding: "6px 12px",
    borderRadius: "16px",
    fontSize: "12px",
    fontWeight: 600,
    letterSpacing: "0.3px",
  },
};

export default PrivacyBadge;
