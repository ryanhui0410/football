import React from "react";

export function ScorelineInput({ value, onChange }) {
  const normalized = value === "-" || value === "—" ? "" : value || "";
  const parts = normalized.split("-");
  const us = parts[0] ?? "";
  const them = parts[1] ?? "";

  const setSide = (side, raw) => {
    const clean = raw.replace(/\D/g, "");
    const nextUs = side === "us" ? clean : us;
    const nextThem = side === "them" ? clean : them;
    if (nextUs === "" && nextThem === "") {
      onChange("");
    } else {
      onChange(`${nextUs}-${nextThem}`);
    }
  };

  const bump = (side, dir) => {
    const cur = parseInt(side === "us" ? us : them) || 0;
    setSide(side, String(Math.max(0, Math.min(99, cur + dir))));
  };

  const Side = ({ side, tag, val }) => (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "4px" }}>
      <span style={{ fontSize: "11px", fontWeight: 700, color: "#475569" }}>{tag}</span>
      <div style={{ display: "flex", gap: "4px", alignItems: "center" }}>
        <button
          type="button"
          onClick={() => bump(side, -1)}
          style={{
            width: "30px",
            height: "30px",
            border: "1px solid #cbd5e1",
            borderRadius: "6px",
            background: "#f8fafc",
            fontSize: "16px",
            cursor: "pointer",
          }}
        >
          −
        </button>
        <input
          type="text"
          inputMode="numeric"
          value={val}
          onChange={(e) => setSide(side, e.target.value)}
          style={{
            width: "44px",
            height: "34px",
            textAlign: "center",
            border: "1px solid #cbd5e1",
            borderRadius: "6px",
            fontWeight: 700,
            fontSize: "16px",
            boxSizing: "border-box",
          }}
        />
        <button
          type="button"
          onClick={() => bump(side, 1)}
          style={{
            width: "30px",
            height: "30px",
            border: "1px solid #cbd5e1",
            borderRadius: "6px",
            background: "#f8fafc",
            fontSize: "16px",
            cursor: "pointer",
          }}
        >
          +
        </button>
      </div>
    </div>
  );

  return (
    <div style={{ display: "flex", gap: "10px", alignItems: "center", justifyContent: "center" }}>
      <Side side="us" tag="TEAM A" val={us} />
      <span style={{ fontSize: "22px", fontWeight: 700, color: "#334155" }}>–</span>
      <Side side="them" tag="TEAM B" val={them} />
    </div>
  );
}

export function StatStepper({ label, value, onChange, max = 99 }) {
  const num = parseInt(value) || 0;
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 0" }}>
      <span style={{ fontSize: "13px", fontWeight: 600, color: "#475569" }}>{label}</span>
      <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
        <button
          type="button"
          onClick={() => onChange(Math.max(0, num - 1))}
          style={{
            width: "32px",
            height: "32px",
            border: "1px solid #cbd5e1",
            borderRadius: "6px",
            background: "#f8fafc",
            fontSize: "16px",
            cursor: "pointer",
          }}
        >
          −
        </button>
        <input
          type="text"
          inputMode="numeric"
          value={value ?? 0}
          onChange={(e) => onChange(Math.min(max, parseInt(e.target.value.replace(/\D/g, "")) || 0))}
          style={{
            width: "48px",
            height: "32px",
            textAlign: "center",
            border: "1px solid #cbd5e1",
            borderRadius: "6px",
            boxSizing: "border-box",
          }}
        />
        <button
          type="button"
          onClick={() => onChange(Math.min(max, num + 1))}
          style={{
            width: "32px",
            height: "32px",
            border: "1px solid #cbd5e1",
            borderRadius: "6px",
            background: "#f8fafc",
            fontSize: "16px",
            cursor: "pointer",
          }}
        >
          +
        </button>
      </div>
    </div>
  );
}