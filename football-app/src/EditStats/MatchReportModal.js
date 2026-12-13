import React from "react";
import MatchLineup from "./MatchLineup";
import MatchWinOdds from "./MatchWinOdds";
import { ScorelineInput } from "./MatchFormControls";
import SlotEditModal from "./SlotEditModal";
import {
  deriveOutcome,
  enrichLineupWithMotm,
  findLineupPlayerTeam,
  getMatchResultFromStats,
  getPlayerMatchStats,
  getRatingColor,
} from "./modifyHelpers";

function MatchReportModal({
  matchReport,
  predictedReport,
  lineupViewMode,
  setLineupViewMode,
  isEditingReport,
  editedLineup,
  setEditedLineup,
  lineupVersion,
  reportPerspective,
  editedResult,
  setEditedResult,
  matchStatsData,
  availablePlayers,
  pictureMap,
  layout,
  slotToEdit,
  setSlotToEdit,
  slotStats,
  setSlotStats,
  onClose,
  onStartEditActual,
  onCopyPredictedToActual,
  onCancelEdit,
  onSaveLineup,
  onSaveOneLessTeam,
  onSaveSlot,
  onRemovePlayer,
}) {
  if (!matchReport && !predictedReport) return null;

  const activeMeta = matchReport || predictedReport;
  const showingPredicted = lineupViewMode === "predicted" && !!predictedReport;
  const displayedLineup = showingPredicted
    ? predictedReport
    : isEditingReport
    ? editedLineup
    : matchReport;

  const matchResult = matchReport
    ? getMatchResultFromStats(matchReport, matchStatsData)
    : "";
  const winLoss =
    matchResult && matchReport
      ? deriveOutcome(matchResult, findLineupPlayerTeam(matchReport, reportPerspective))
      : "";

  const handleSlotClick = (team, idx, player) => {
    setSlotToEdit({ team, idx, player });
    if (player) {
      const stat = getPlayerMatchStats(
        matchStatsData,
        player.Contributor,
        activeMeta.date,
        activeMeta.location,
        activeMeta.time
      );
      setSlotStats({
        rating: player.rating ?? (stat ? parseFloat(stat.Rating) : ""),
        goal: player.goal ?? (stat ? parseInt(stat.Goal) || 0 : 0),
        assist: player.assist ?? (stat ? parseInt(stat.Assist) || 0 : 0),
        error: player.error ?? (stat ? parseInt(stat.Error) || 0 : 0),
        ownGoal: player.ownGoal ?? (stat ? parseInt(stat["Own Goal"]) || 0 : 0),
        assistTo: player.assistTo ?? (stat?.["Assist to"] || ""),
        leftFoot: player.leftFoot ?? (stat ? parseInt(stat["Left Foot"]) || 0 : 0),
        rightFoot: player.rightFoot ?? (stat ? parseInt(stat["Right Foot"]) || 0 : 0),
        head: player.head ?? (stat ? parseInt(stat.Head) || 0 : 0),
        other: player.other ?? (stat ? parseInt(stat["Other body parts"]) || 0 : 0),
        manOfTheMatch:
          player.manOfTheMatch ?? (stat ? stat["Man of the Match"] === true : false),
        assistToCount:
          player.assistToCount ?? (stat ? parseInt(stat["Assist to count"]) || 0 : 0),
      });
    } else {
      setSlotStats(null);
    }
  };

  const formationOptions =
    displayedLineup?.matchType === "7v7"
      ? ["3-2-1"]
      : ["4-4-2", "4-3-3", "3-5-2", "4-2-3-1"];
  const activeOneLess = showingPredicted
    ? ""
    : (isEditingReport ? editedLineup?.oneLessTeam : matchReport?.oneLessTeam) || "";
  return (
    <div className="report-overlay" onClick={onClose}>
      <div
        className="report-modal"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: "1000px",
          width: "95%",
          maxHeight: "90vh",
          overflowY: "auto",
          padding: "25px",
        }}
      >
        <button className="report-close" onClick={onClose}>
          ✕
        </button>
        <h2 className="report-title">
          {showingPredicted && !matchReport
            ? `🔮 Predicted: ${activeMeta.date}`
            : `⚽ Match Report: ${activeMeta.date}`}
        </h2>
        {activeMeta.location && (
          <p className="report-meta">
            📍 {activeMeta.location} {activeMeta.time && `• 🕒 ${activeMeta.time}`}
          </p>
        )}

        {/* ══════ PREDICTED / ACTUAL TOGGLE & COPY CONTROLS ══════ */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "8px",
            justifyContent: "center",
            alignItems: "center",
            marginBottom: "14px",
          }}
        >
          <button
            type="button"
            disabled={!matchReport && !isEditingReport}
            onClick={() => setLineupViewMode("actual")}
            style={{
              padding: "8px 14px",
              borderRadius: "8px",
              border: !showingPredicted ? "2px solid #2563eb" : "1px solid #cbd5e1",
              background: !showingPredicted ? "#eff6ff" : "#f8fafc",
              color:
                !matchReport && !isEditingReport
                  ? "#94a3b8"
                  : !showingPredicted
                  ? "#1d4ed8"
                  : "#475569",
              fontWeight: 700,
              cursor: !matchReport && !isEditingReport ? "not-allowed" : "pointer",
            }}
          >
            ⚽ Actual Lineup{!matchReport && !isEditingReport ? " (None)" : ""}
          </button>

          <button
            type="button"
            disabled={!predictedReport}
            onClick={() => setLineupViewMode("predicted")}
            style={{
              padding: "8px 14px",
              borderRadius: "8px",
              border: showingPredicted ? "2px solid #7c3aed" : "1px solid #cbd5e1",
              background: showingPredicted ? "#f5f3ff" : "#f8fafc",
              color: !predictedReport ? "#94a3b8" : showingPredicted ? "#6d28d9" : "#475569",
              fontWeight: 700,
              cursor: !predictedReport ? "not-allowed" : "pointer",
            }}
          >
            🔮 Predicted Lineup{!predictedReport ? " (None)" : ""}
          </button>

          {predictedReport && (
            <button
              type="button"
              onClick={onCopyPredictedToActual}
              style={{
                padding: "8px 14px",
                borderRadius: "8px",
                border: "none",
                background: "#7c3aed",
                color: "#fff",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              📋 Copy Predicted → Actual &amp; Edit
            </button>
          )}

          {!showingPredicted && matchReport && !isEditingReport && (
            <button
              type="button"
              onClick={onStartEditActual}
              style={{
                padding: "8px 14px",
                borderRadius: "8px",
                border: "none",
                background: "#3b82f6",
                color: "#fff",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              ✏️ Edit Actual Lineup
            </button>
          )}
        </div>

        {/* ══════ SCORELINE ══════ */}
        {!showingPredicted && isEditingReport ? (
          <div
            style={{
              background: "#f8fafc",
              borderRadius: "12px",
              padding: "14px",
              marginBottom: "10px",
            }}
          >
            <div
              style={{
                fontSize: "11px",
                fontWeight: 700,
                color: "#64748b",
                textTransform: "uppercase",
                textAlign: "center",
                marginBottom: "6px",
              }}
            >
              ⚽ Match Result (Team A – Team B)
            </div>
            <ScorelineInput value={editedResult} onChange={setEditedResult} />
          </div>
        ) : !showingPredicted ? (
          <div
            className="report-result-header"
            style={{
              justifyContent: "center",
              border: "none",
              background: "transparent",
              padding: "10px 0",
              marginBottom: "6px",
            }}
          >
            <div className="result-score-center">
              <span className="result-score">{matchResult || "—"}</span>
              {winLoss && <span className={`result-wl ${winLoss.toLowerCase()}`}>{winLoss}</span>}
            </div>
          </div>
        ) : null}

        {/* ══════ WINNING PERCENTAGE ══════ */}
        {displayedLineup && (
    <MatchWinOdds
      teamA={displayedLineup.teamA}
      teamB={displayedLineup.teamB}
      availablePlayers={availablePlayers}
      matchStatsData={matchStatsData}
      location={activeMeta.location}
      matchResult={showingPredicted ? "" : matchResult || editedResult || ""}
      savedOdds={showingPredicted ? predictedReport.winOdds : null}
      allowOneLessToggle={!showingPredicted}
      oneLessTeam={activeOneLess}
      onOneLessTeamChange={(team) => {
        if (isEditingReport) {
          setEditedLineup((prev) => (prev ? { ...prev, oneLessTeam: team } : prev));
        } else if (onSaveOneLessTeam) {
          onSaveOneLessTeam(team);
        }
      }}
    />
  )}

        {/* ══════ LINEUP PITCH ══════ */}
        {displayedLineup ? (
          <div style={{ marginTop: "10px" }}>
            <h3 style={{ textAlign: "center", marginBottom: "15px", color: "#444" }}>
              {showingPredicted
                ? "🔮 Predicted Tactical Lineup"
                : isEditingReport
                ? "✏️ Edit Actual Tactical Lineup"
                : "Actual Tactical Lineup"}
            </h3>

            <div style={{ position: "relative" }}>
              <MatchLineup
                key={`lineup-${showingPredicted ? "pred" : isEditingReport ? "edit" : "view"}-${lineupVersion}`}
                matchData={{
                  Date: activeMeta.date,
                  Location: activeMeta.location,
                  Time: activeMeta.time,
                }}
                initialLineup={
                  showingPredicted
                    ? displayedLineup
                    : enrichLineupWithMotm(displayedLineup, matchStatsData)
                }
                readOnly={showingPredicted || !isEditingReport}
                pictureMap={pictureMap}
                editMode={!showingPredicted && isEditingReport}
                layout={layout}
                availablePlayers={availablePlayers}
                formationOptions={formationOptions}
                getRatingColor={getRatingColor}
                getPlayerMatchStats={(playerName, d, loc, t) =>
                  getPlayerMatchStats(matchStatsData, playerName, d, loc, t)
                }
                onLineupChange={(newLineup) => {
                  setEditedLineup((prev) => ({ ...prev, ...newLineup }));
                }}
                onSlotClick={handleSlotClick}
              />
            </div>

            {!showingPredicted && isEditingReport && (
              <div
                style={{
                  marginTop: "20px",
                  display: "flex",
                  gap: "12px",
                  justifyContent: "flex-end",
                }}
              >
                <button
                  onClick={onCancelEdit}
                  style={{
                    padding: "10px 20px",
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
                  onClick={onSaveLineup}
                  style={{
                    padding: "10px 20px",
                    background: "#10b981",
                    color: "#fff",
                    border: "none",
                    borderRadius: "6px",
                    cursor: "pointer",
                    fontWeight: 600,
                    boxShadow: "0 4px 12px rgba(16,185,129,0.3)",
                  }}
                >
                  💾 Save Actual Lineup
                </button>
              </div>
            )}
          </div>
        ) : (
          <div style={{ textAlign: "center", padding: "30px", color: "#64748b" }}>
            No actual lineup saved yet for this match.
          </div>
        )}

        <SlotEditModal
    slotToEdit={slotToEdit}
    setSlotToEdit={setSlotToEdit}
    slotStats={slotStats}
    setSlotStats={setSlotStats}
    matchReport={activeMeta}
    matchStatsData={matchStatsData}
    availablePlayers={availablePlayers}
    pictureMap={pictureMap}
    onClose={() => setSlotToEdit(null)}
    onSaveSlot={onSaveSlot}
    onRemovePlayer={onRemovePlayer}
  />
      </div>
    </div>
  );
}

export default MatchReportModal;