import React, { useRef } from "react";
import PlayerPicker from "./PlayerPicker";
import { StatStepper } from "./MatchFormControls";
import {
  getPartner,
  getPlayerAttributes,
  getPlayerMatchStats,
  getRatingColor,
  getRecentForm,
  getSeasonSummary,
  prevRatingOf,
} from "./modifyHelpers";

function SlotEditModal({
  slotToEdit,
  setSlotToEdit,
  slotStats,
  setSlotStats,
  matchReport,
  matchStatsData,
  availablePlayers,
  pictureMap,
  onClose,
  onSaveSlot,
  onRemovePlayer,
}) {
  const ratingSectionRef = useRef(null);

  if (!slotToEdit) return null;

  const handleSlotPicture = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => setSlotStats((prev) => ({ ...prev, picture: reader.result }));
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handlePlayerSelect = (selected) => {
    if (!selected) {
      setSlotToEdit((prev) => ({ ...prev, player: null }));
      setSlotStats(null);
      return;
    }

    setSlotToEdit((prev) => ({
      ...prev,
      player: {
        Contributor: selected.Contributor,
        picture: selected.picture || `/${selected.Contributor}.jpeg`,
        rating: prev.player?.rating !== undefined ? prev.player.rating : "",
      },
    }));

    const stat = getPlayerMatchStats(
      matchStatsData,
      selected.Contributor,
      matchReport.date,
      matchReport.location,
      matchReport.time
    );

    setSlotStats({
      rating: prevRatingOf(selected, stat),
      goal: parseInt(selected.goal) || (stat ? parseInt(stat.Goal) || 0 : 0),
      assist: parseInt(selected.assist) || (stat ? parseInt(stat.Assist) || 0 : 0),
      error: parseInt(selected.error) || (stat ? parseInt(stat.Error) || 0 : 0),
      ownGoal: parseInt(selected.ownGoal) || (stat ? parseInt(stat["Own Goal"]) || 0 : 0),
      assistToCount:
        selected.assistToCount ?? (stat ? parseInt(stat["Assist to count"]) || 0 : 0),
      leftFoot: parseInt(selected.leftFoot) || (stat ? parseInt(stat["Left Foot"]) || 0 : 0),
      rightFoot: parseInt(selected.rightFoot) || (stat ? parseInt(stat["Right Foot"]) || 0 : 0),
      head: parseInt(selected.head) || (stat ? parseInt(stat.Head) || 0 : 0),
      other: parseInt(selected.other) || (stat ? parseInt(stat["Other body parts"]) || 0 : 0),
      manOfTheMatch:
        selected.manOfTheMatch === true || (stat ? stat["Man of the Match"] === true : false),
    });

    setTimeout(() => {
      if (ratingSectionRef.current) {
        ratingSectionRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 150);
  };

  const pname = slotToEdit.player?.Contributor;
  const summary = pname ? getSeasonSummary(matchStatsData, pname) : null;
  const attributes = pname ? getPlayerAttributes(availablePlayers, pname) : null;
  const recentForm = pname ? getRecentForm(matchStatsData, pname) : [];

  return (
    <div className="slot-edit-overlay" onClick={onClose}>
      <div className="slot-edit-modal" onClick={(e) => e.stopPropagation()}>
        <button className="slot-edit-close" onClick={onClose}>
          ✕
        </button>
        <h3>{slotToEdit.player ? "Edit Player" : "Add Player"}</h3>

        <div style={{ marginBottom: "16px" }}>
          <PlayerPicker
            availablePlayers={availablePlayers}
            pictureMap={pictureMap}
            value={pname || ""}
            onSelect={handlePlayerSelect}
          />
        </div>

        {slotToEdit.player && (
          <div style={{ marginBottom: "16px" }}>
            <label
              style={{
                display: "block",
                fontWeight: 600,
                marginBottom: "6px",
                color: "#334155",
              }}
            >
              Profile Picture
            </label>
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              {slotStats?.picture && (
                <img
                  src={slotStats.picture}
                  alt="Preview"
                  style={{
                    width: "56px",
                    height: "56px",
                    borderRadius: "50%",
                    objectFit: "cover",
                    border: "2px solid #cbd5e1",
                  }}
                />
              )}
              <label
                style={{
                  padding: "8px 16px",
                  background: "#eff6ff",
                  color: "#1d4ed8",
                  borderRadius: "8px",
                  cursor: "pointer",
                  fontWeight: 600,
                  fontSize: "13px",
                }}
              >
                📷 Choose New Photo
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: "none" }}
                  onChange={handleSlotPicture}
                />
              </label>
            </div>
          </div>
        )}

        {slotToEdit.player && summary && (
          <>
            <div className="pd-section pd-summary">
              <h4>📊 Season Summary</h4>
              {summary.matchCount > 0 ? (
                <div className="pd-stat-grid">
                  <div className="pd-stat-item">
                    <span className="pd-stat-value" style={{ color: "#16a34a" }}>
                      {summary.goals}
                    </span>
                    <span className="pd-stat-label">Goals</span>
                  </div>
                  <div className="pd-stat-item">
                    <span className="pd-stat-value" style={{ color: "#2563eb" }}>
                      {summary.assists}
                    </span>
                    <span className="pd-stat-label">Assists</span>
                  </div>
                  <div className="pd-stat-item">
                    <span className="pd-stat-value" style={{ color: "#f59e0b" }}>
                      {summary.motmCount}
                    </span>
                    <span className="pd-stat-label">MOTM</span>
                  </div>
                  <div className="pd-stat-item">
                    <span
                      className="pd-stat-value"
                      style={{ color: getRatingColor(summary.avgRating) }}
                    >
                      {summary.avgRating || "—"}
                    </span>
                    <span className="pd-stat-label">Avg ({summary.matchCount})</span>
                  </div>
                </div>
              ) : (
                <div className="pd-empty">No season stats yet</div>
              )}
            </div>

            {attributes && attributes.length > 0 && (
              <div className="pd-section pd-attributes">
                <h4>🎯 Player Attributes</h4>
                <div className="pd-attr-grid">
                  {attributes.map((a) => (
                    <div key={a.label} className="pd-attr-item">
                      <span className="pd-attr-value">{a.value}</span>
                      <span className="pd-attr-label">{a.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {recentForm.length > 0 && (
              <div className="pd-section pd-form">
                <h4>📈 Recent Form</h4>
                <div className="pd-form-row">
                  {recentForm.map((m, i) => {
                    const r = parseFloat(m.Rating);
                    const bg = !isNaN(r)
                      ? r >= 7
                        ? "#16a34a"
                        : r >= 5
                        ? "#eab308"
                        : "#ef4444"
                      : "#9ca3af";
                    const isMotm = m["Man of the Match"] === true;
                    return (
                      <div
                        key={i}
                        className={`pd-form-chip ${isMotm ? "pd-form-motm" : ""}`}
                        style={{ background: bg }}
                        title={`${m.Date} — ${m.Location || ""} | Rating: ${m.Rating || "—"}${
                          isMotm ? " ⭐MOTM" : ""
                        }`}
                      >
                        <span className="pd-form-rating">{m.Rating || "—"}</span>
                        <span className="pd-form-date">{m.Date}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}

        {slotToEdit.player && slotStats && (
          <>
            <div ref={ratingSectionRef} style={{ marginBottom: "10px", scrollMarginTop: "10px" }}>
              <label
                style={{
                  display: "block",
                  fontWeight: 600,
                  marginBottom: "6px",
                  color: "#334155",
                }}
              >
                Match Rating (0-10.0):
              </label>
              <input
                type="number"
                min="0"
                max="10"
                step="0.1"
                value={
                  slotStats.rating !== "" && slotStats.rating !== undefined
                    ? slotStats.rating
                    : ""
                }
                onChange={(e) => {
                  const val = e.target.value;
                  setSlotStats((prev) => ({
                    ...prev,
                    rating: val === "" ? "" : parseFloat(val),
                  }));
                }}
              />
            </div>

            <div style={{ borderTop: "2px solid #e2e8f0", paddingTop: "10px", marginBottom: "16px" }}>
              <h4
                style={{
                  margin: "0 0 6px",
                  fontFamily: "'Oswald', sans-serif",
                  color: "#1e3a8a",
                  textTransform: "uppercase",
                  fontSize: "12px",
                  letterSpacing: "0.1em",
                }}
              >
                ⚽ Match Stats
              </h4>

              <StatStepper
                label="Goal"
                value={slotStats.goal}
                onChange={(v) => setSlotStats((s) => ({ ...s, goal: v }))}
              />
              <StatStepper
                label="Assist"
                value={slotStats.assist}
                onChange={(v) => setSlotStats((s) => ({ ...s, assist: v }))}
              />

              {getPartner(pname) && slotStats.assist > 0 && (
                <StatStepper
                  label={`No. of assist to ${getPartner(pname)}`}
                  value={slotStats.assistToCount ?? 0}
                  max={slotStats.assist}
                  onChange={(v) => setSlotStats((s) => ({ ...s, assistToCount: v }))}
                />
              )}

              <StatStepper
                label="Left Foot"
                value={slotStats.leftFoot}
                onChange={(v) => setSlotStats((s) => ({ ...s, leftFoot: v }))}
              />
              <StatStepper
                label="Right Foot"
                value={slotStats.rightFoot}
                onChange={(v) => setSlotStats((s) => ({ ...s, rightFoot: v }))}
              />
              <StatStepper
                label="Head"
                value={slotStats.head}
                onChange={(v) => setSlotStats((s) => ({ ...s, head: v }))}
              />
              <StatStepper
                label="Other Body Parts"
                value={slotStats.other}
                onChange={(v) => setSlotStats((s) => ({ ...s, other: v }))}
              />

              {(() => {
                const bodyTotal =
                  (slotStats.leftFoot || 0) +
                  (slotStats.rightFoot || 0) +
                  (slotStats.head || 0) +
                  (slotStats.other || 0);
                const tallyOk = (slotStats.goal || 0) === bodyTotal;
                return tallyOk ? (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      background: "#dcfce7",
                      border: "1px solid #86efac",
                      color: "#166534",
                      borderRadius: "8px",
                      padding: "8px 10px",
                      fontSize: "12px",
                      fontWeight: 600,
                      marginTop: "6px",
                    }}
                  >
                    ✓ Goal ({slotStats.goal || 0}) = LF ({slotStats.leftFoot || 0}) + RF (
                    {slotStats.rightFoot || 0}) + Head ({slotStats.head || 0}) + Other (
                    {slotStats.other || 0})
                  </div>
                ) : (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      background: "#fef2f2",
                      border: "1px solid #fca5a5",
                      color: "#b91c1c",
                      borderRadius: "8px",
                      padding: "8px 10px",
                      fontSize: "12px",
                      fontWeight: 600,
                      marginTop: "6px",
                    }}
                  >
                    ⚠ Mismatch: Goal ({slotStats.goal || 0}) ≠ breakdown total ({bodyTotal}) — off
                    by {Math.abs((slotStats.goal || 0) - bodyTotal)}
                  </div>
                );
              })()}

              <StatStepper
                label="Own Goal"
                value={slotStats.ownGoal}
                onChange={(v) => setSlotStats((s) => ({ ...s, ownGoal: v }))}
              />
              <StatStepper
                label="Error"
                value={slotStats.error}
                onChange={(v) => setSlotStats((s) => ({ ...s, error: v }))}
              />

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  padding: "12px 0",
                  marginTop: "8px",
                  borderTop: "2px solid #e2e8f0",
                  cursor: "pointer",
                }}
                onClick={() =>
                  setSlotStats((s) => ({ ...s, manOfTheMatch: !s.manOfTheMatch }))
                }
              >
                <input
                  type="checkbox"
                  checked={!!slotStats.manOfTheMatch}
                  onChange={(e) =>
                    setSlotStats((s) => ({ ...s, manOfTheMatch: e.target.checked }))
                  }
                  style={{ width: "22px", height: "22px", cursor: "pointer", accentColor: "#f59e0b" }}
                />
                <label
                  style={{
                    fontWeight: 700,
                    fontSize: "15px",
                    color: slotStats.manOfTheMatch ? "#b45309" : "#475569",
                    cursor: "pointer",
                    userSelect: "none",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  ⭐ Man of the Match
                </label>
              </div>
            </div>
          </>
        )}

        <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", flexWrap: "wrap" }}>
    {slotToEdit.player && (
      <button
        type="button"
        onClick={onRemovePlayer}
        style={{
          padding: "10px 16px",
          background: "#fee2e2",
          color: "#b91c1c",
          border: "1px solid #fca5a5",
          borderRadius: "6px",
          cursor: "pointer",
          fontWeight: 700,
          marginRight: "auto",
        }}
      >
        🗑️ Remove Player
      </button>
    )}
    <button
      type="button"
      onClick={onClose}
      style={{
        padding: "10px 16px",
        background: "#e2e8f0",
        border: "none",
        borderRadius: "6px",
        cursor: "pointer",
        fontWeight: 600,
      }}
    >
      Cancel
    </button>
    <button
      type="button"
      onClick={onSaveSlot}
      style={{
        padding: "10px 16px",
        background: "#3b82f6",
        color: "#fff",
        border: "none",
        borderRadius: "6px",
        cursor: "pointer",
        fontWeight: 600,
      }}
    >
      Save to Pitch
    </button>
  </div>
      </div>
    </div>
  );
}

export default SlotEditModal;