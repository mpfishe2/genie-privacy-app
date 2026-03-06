import React from "react";
import type { TableData } from "../api";

interface ResultTableProps {
  data: TableData;
}

const ResultTable: React.FC<ResultTableProps> = ({ data }) => {
  if (data.columns.length === 0) {
    return null;
  }

  return (
    <div style={styles.wrapper}>
      <table style={styles.table}>
        <thead>
          <tr>
            {data.columns.map((col) => (
              <th key={col} style={styles.th}>
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row, ri) => (
            <tr
              key={ri}
              style={ri % 2 === 0 ? styles.rowEven : styles.rowOdd}
            >
              {row.map((cell, ci) => (
                <td key={ci} style={styles.td}>
                  {cell ?? ""}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  wrapper: {
    overflowX: "auto",
    marginTop: "8px",
    borderRadius: "8px",
    border: "1px solid #e2e8f0",
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
    fontSize: "13px",
  },
  th: {
    textAlign: "left",
    padding: "10px 14px",
    backgroundColor: "#f1f5f9",
    color: "#475569",
    fontWeight: 600,
    borderBottom: "2px solid #e2e8f0",
    whiteSpace: "nowrap",
  },
  td: {
    padding: "8px 14px",
    color: "#334155",
    borderBottom: "1px solid #f1f5f9",
  },
  rowEven: {
    backgroundColor: "#ffffff",
  },
  rowOdd: {
    backgroundColor: "#f8fafc",
  },
};

export default ResultTable;
