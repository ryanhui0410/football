import React from "react";
import MatchLineup from "./MatchLineup";
import MatchWinOdds from "./MatchWinOdds";
import { ScorelineInput } from "./MatchFormControls";
import SlotEditModal from "./SlotEditModal";
import {
  deriveOutcome,
  enrichLineupWithMotm,
  findLineupPlayerTeam,
  getPlayerMatchStats,
  getRatingColor,
  getTeamRoster,
} from "./modifyHelpers";

function MatchReportModal({
  matchReport,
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
  onCancelEdit,
  onSaveLineup,
  onSaveSlot,
}) {
  if (!matchReport) return null;

  let matchResult = matchReport.matchResult || "";
  let winLoss = "";

  if (!matchResult) {
    const allPlayers = [
      ...getTeamRoster(matchReport.teamA),
      ...getTeamRoster(matchReport.teamB),
    ].filter((p) => p != null);
    for (const p of allPlayers) {
      const stat = getPlayerMatchStats(
        matchStatsData,
        p.Contributor,
        matchReport.date,
        matchReport.location,
        matchReport.time
      );
      if (stat && stat["Match result"]) {
        matchResult = stat["Match result"];
        break;
      }
    }
  }

  if (matchResult) {
    const myTeam = findLineupPlayerTeam(matchReport, reportPerspective);
    winLoss = deriveOutcome(matchResult, myTeam);
  }

  const handleSlotClick = (team, idx, player) => {
    setSlotToEdit({ team, idx, player });
    if (player) {
      const stat = getPlayerMatchStats(
        matchStatsData,
        player.Contributor,
        matchReport.date,
        matchReport.location,
        matchReport.time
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
        <h2 className="report-title">⚽ Match Report: {matchReport.date}</h2>
        {matchReport.location && (
          <p className="report-meta">
            📍 {matchReport.location} {matchReport.time && `• 🕒 ${matchReport.time}`}
          </p>
        )}

        {isEditingReport ? (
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
        ) : (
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
        )}

        <MatchWinOdds
          teamA={matchReport.teamA}
          teamB={matchReport.teamB}
          availablePlayers={availablePlayers}
          location={matchReport.location}
          matchResult={matchReport.matchResult || editedResult || ""}
        />

        <div style={{ marginTop: "10px" }}>
          <h3 style={{ textAlign: "center", marginBottom: "15px", color: "#444" }}>
            {isEditingReport ? "✏️ Edit Tactical Lineup" : "Tactical Lineup"}
          </h3>

          <div style={{ position: "relative" }}>
            <MatchLineup
              key={`lineup-${isEditingReport ? "edit" : "view"}-${lineupVersion}`}
              matchData={{
                Date: matchReport.date,
                Location: matchReport.location,
                Time: matchReport.time,
              }}
              initialLineup={enrichLineupWithMotm(
                isEditingReport ? editedLineup : matchReport,
                matchStatsData
              )}
              readOnly={!isEditingReport}
              pictureMap={pictureMap}
              editMode={isEditingReport}
              layout={layout}
              availablePlayers={availablePlayers}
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

          {isEditingReport && (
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
                💾 Save Lineup
              </button>
            </div>
          )}
        </div>

        <SlotEditModal
          slotToEdit={slotToEdit}
          setSlotToEdit={setSlotToEdit}
          slotStats={slotStats}
          setSlotStats={setSlotStats}
          matchReport={matchReport}
          matchStatsData={matchStatsData}
          availablePlayers={availablePlayers}
          pictureMap={pictureMap}
          onClose={() => setSlotToEdit(null)}
          onSaveSlot={onSaveSlot}
        />
      </div>
    </div>
  );
}

export default MatchReportModal;