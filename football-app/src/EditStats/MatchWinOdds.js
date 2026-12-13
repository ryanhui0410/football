import React, { useState } from "react";
import "./MatchWinOdds.css";

// ── Position groupings ──
const POSITION_GROUPS = {
  GK: ["GK"],
  DEF: ["LB", "CB", "RB", "LWB", "RWB"],
  MID: ["LM", "CM", "RM", "CDM", "CAM", "LAM", "RAM", "DM", "AM"],
  FWD: ["ST", "CF", "SS", "LW", "RW"],
};

const GROUP_WEIGHT = 0.25; // each group = 25%

function getPositionGroup(label) {
  const upper = (label || "").toUpperCase();
  for (const [group, positions] of Object.entries(POSITION_GROUPS)) {
    if (positions.includes(upper)) return group;
  }
  return null;
}

const RECENT_MATCH_WINDOW = 5;
const MAX_FORM_BOOST = 2.0;

function countActiveStarters(teamObj) {
  if (!teamObj) return 0;
  const playersArr = Array.isArray(teamObj.players)
    ? teamObj.players
    : Object.values(teamObj.players || {});
  return playersArr.filter((p) => p && p.Contributor).length;
}

function isPlayerOnTeam(teamObj, playerName) {
  if (!teamObj || !playerName) return false;
  const target = playerName.trim().toLowerCase();
  const playersArr = Array.isArray(teamObj.players)
    ? teamObj.players
    : Object.values(teamObj.players || {});
  const subsArr = Array.isArray(teamObj.subs)
    ? teamObj.subs
    : Object.values(teamObj.subs || {});

  return [...playersArr, ...subsArr].some(
    (p) => p && (p.Contributor || "").trim().toLowerCase() === target
  );
}

function parseMatchDate(dateStr) {
  if (!dateStr) return 0;
  const parts = String(dateStr).split("/");
  if (parts.length === 3) {
    const parsed = new Date(parts[2], parts[0] - 1, parts[1]).getTime();
    if (!isNaN(parsed)) return parsed;
  }
  const fallback = new Date(dateStr).getTime();
  return isNaN(fallback) ? 0 : fallback;
}

export function getPlayerContributionBoost(playerName, matchStatsData = []) {
  if (!playerName || !Array.isArray(matchStatsData) || !matchStatsData.length) {
    return 0;
  }
  const target = playerName.trim().toLowerCase();

  const recentMatches = matchStatsData
    .filter((row) => (row?.Contributor || "").trim().toLowerCase() === target)
    .sort((a, b) => parseMatchDate(b.Date) - parseMatchDate(a.Date))
    .slice(0, RECENT_MATCH_WINDOW);

  if (!recentMatches.length) return 0;

  const avgContrib =
    recentMatches.reduce((sum, row) => {
      const explicit = parseFloat(row?.["Goal Contribution"]);
      if (!isNaN(explicit)) return sum + explicit;
      const goals = parseFloat(row?.Goal) || 0;
      const assists = parseFloat(row?.Assist) || 0;
      return sum + goals + assists;
    }, 0) / recentMatches.length;

  const normalized = Math.max(0, Math.min(1, avgContrib / 1.5));
  return Number((normalized * MAX_FORM_BOOST).toFixed(2));
}

const CHUN_TEAM_A_PENALTY = -1.5;
const WOODY_TEAM_A_PENALTY = -1.5;

export function getKeyPlayerFormAdjustments(teamA, teamB, matchStatsData = []) {
  const ryanBoost = getPlayerContributionBoost("Ryan", matchStatsData);
  const darrenBoost = getPlayerContributionBoost("Darren", matchStatsData);

  const ryanOnA = isPlayerOnTeam(teamA, "Ryan");
  const ryanOnB = isPlayerOnTeam(teamB, "Ryan");
  const darrenOnA = isPlayerOnTeam(teamA, "Darren");
  const darrenOnB = isPlayerOnTeam(teamB, "Darren");
  const chunOnA = isPlayerOnTeam(teamA, "Chun");
  const woodyOnA = isPlayerOnTeam(teamA, "Woody");

  let boostA = 0;
  let boostB = 0;

  if (ryanOnA) boostA += ryanBoost;
  if (ryanOnB) boostB += ryanBoost;

  if (darrenOnA) boostA += darrenBoost;
  if (darrenOnB) boostB += darrenBoost;

  const combinedForm =
    (ryanOnA || ryanOnB ? ryanBoost : 0) + (darrenOnA || darrenOnB ? darrenBoost : 0);
  const teamATilt = combinedForm * 0.25;
  const chunAdjustment = chunOnA ? CHUN_TEAM_A_PENALTY : 0;
  const woodyAdjustment = woodyOnA ? WOODY_TEAM_A_PENALTY : 0;

  return {
    boostA: boostA + teamATilt + chunAdjustment + woodyAdjustment,
    boostB,
    ryanBoost,
    darrenBoost,
    chunOnA,
    woodyOnA,
    splitTeams: (ryanOnA && darrenOnB) || (ryanOnB && darrenOnA),
  };
}

export function getTeamAvgRating(teamObj, availablePlayers = [], formationLabels = []) {
  if (!teamObj) return null;

  const playersArr = Array.isArray(teamObj.players)
    ? teamObj.players
    : Object.values(teamObj.players || {});
  const subsArr = Array.isArray(teamObj.subs)
    ? teamObj.subs
    : Object.values(teamObj.subs || {});

  const roster = [];
  playersArr.forEach((p, idx) => {
    if (p && p.Contributor) {
      roster.push({ player: p, position: formationLabels[idx] || "" });
    }
  });
  subsArr.forEach((p) => {
    if (p && p.Contributor) {
      roster.push({ player: p, position: "SUB" });
    }
  });

  if (!roster.length) return null;

  const getPlayerRating = (p) => {
    const target = p.Contributor.trim().toLowerCase();
    const prof = availablePlayers.find(
      (ap) => (ap.Contributor || "").trim().toLowerCase() === target
    );
    const val = prof?.overall ?? prof?.PAC ?? prof?.DIV ?? p.rating;
    const num = parseFloat(val);
    return isNaN(num) ? 70 : num;
  };

  const groupRatings = { GK: [], DEF: [], MID: [], FWD: [], OTHER: [] };

  roster.forEach(({ player, position }) => {
    const rating = getPlayerRating(player);
    const group = getPositionGroup(position) || getPositionGroup(player.position) || "OTHER";
    groupRatings[group].push(rating);
  });

  if (groupRatings.OTHER.length > 0) {
    groupRatings.MID.push(...groupRatings.OTHER);
    groupRatings.OTHER = [];
  }

  let totalWeight = 0;
  let weightedSum = 0;

  ["GK", "DEF", "MID", "FWD"].forEach((group) => {
    const ratings = groupRatings[group];
    if (ratings.length > 0) {
      const groupAvg = ratings.reduce((sum, r) => sum + r, 0) / ratings.length;
      weightedSum += groupAvg * GROUP_WEIGHT;
      totalWeight += GROUP_WEIGHT;
    }
  });

  if (totalWeight === 0) return null;
  return weightedSum / totalWeight;
}

const VENUE_BOOSTS = {
  "跑馬地": 1.3,
  "傑志": 1.2,
  "摩士": 1.1,
  "香港仔": 1.05,
  "蒲崗村": -1.2,
  "櫻桃街": -1.2,
  "顯田": -1.4,
  "大坑東": -1.5,
  "九龍仔": -1.6,
  "曾大屋": -1.4,
  "馬鞍山游樂場": -1.5,
  "沙田運動場": -1.7,
  "夏鼎基": -1.4,
  "廣福球場": -1.5,
};

function getVenueBoost(location) {
  const loc = (location || "").trim().toLowerCase();
  if (!loc) return 0;

  for (const [venue, boost] of Object.entries(VENUE_BOOSTS)) {
    if (loc.includes(venue.toLowerCase())) {
      return boost;
    }
  }
  return 0;
}

/**
 * Calculates Team A Win %, Draw %, and Team B Win %,
 * including optional 1-player-less handicap (`oneLessAdj = { penaltyA, penaltyB }`).
 */
export function calcMatchWinOdds(
  avgA,
  avgB,
  location = "",
  formAdj = { boostA: 0, boostB: 0 },
  oneLessAdj = { penaltyA: 0, penaltyB: 0 }
) {
  if (avgA == null || avgB == null) return null;
  const venueBoost = getVenueBoost(location);
  const effectiveAvgA = avgA + venueBoost + (formAdj.boostA || 0) + (oneLessAdj.penaltyA || 0);
  const effectiveAvgB = avgB + (formAdj.boostB || 0) + (oneLessAdj.penaltyB || 0);
  const diff = effectiveAvgA - effectiveAvgB;

  const rawA = 1 / (1 + Math.exp(-diff / 5.8));
  const drawWeight = 0.12 * Math.exp(-Math.pow(diff / 7.0, 2));
  const nonDraw = 1 - drawWeight;

  let teamA = Math.round(nonDraw * rawA * 100);
  let draw = Math.round(drawWeight * 100);
  let teamB = 100 - teamA - draw;

  if (teamB < 0) {
    teamB = 0;
    const total = teamA + draw || 1;
    teamA = Math.round((teamA / total) * 100);
    draw = 100 - teamA;
  }

  return {
    teamA,
    draw,
    teamB,
    isHome: venueBoost > 0,
    isAway: venueBoost < 0,
    venueBoost,
    effectiveAvgA,
    effectiveAvgB,
  };
}

export function parseScoreWinner(matchResult) {
  const parts = (matchResult || "").split("-").map((s) => parseInt(s.trim(), 10));
  if (parts.length !== 2 || isNaN(parts[0]) || isNaN(parts[1])) return null;
  if (parts[0] > parts[1]) return "A";
  if (parts[1] > parts[0]) return "B";
  return "D";
}

export const FORMATION_LABELS_MAP = {
  "4-4-2": ["GK", "LB", "CB", "CB", "RB", "LM", "CM", "CM", "RM", "ST", "ST"],
  "4-3-3": ["GK", "LB", "CB", "CB", "RB", "CDM", "CM", "CM", "LW", "ST", "RW"],
  "3-5-2": ["GK", "CB", "CB", "CB", "LWB", "CM", "CM", "CM", "RWB", "ST", "ST"],
  "4-2-3-1": ["GK", "LB", "CB", "CB", "RB", "CDM", "CDM", "LAM", "CAM", "RAM", "ST"],
  "3-2-1": ["GK", "LB", "CB", "RB", "LM", "RM", "ST"],
};

export function getFormationLabels(teamObj) {
  const formation = teamObj?.formation || "4-4-2";
  return FORMATION_LABELS_MAP[formation] || FORMATION_LABELS_MAP["4-4-2"];
}

function MatchWinOdds({
  teamA,
  teamB,
  availablePlayers = [],
  matchStatsData = [],
  matchResult = "",
  location = "",
  savedOdds = null,
  allowOneLessToggle = true,
  oneLessTeam: controlledOneLess,
  onOneLessTeamChange,
}) {
  const [internalOneLess, setInternalOneLess] = useState("");
  const [showOneLessSelector, setShowOneLessSelector] = useState(false);

  const activeOneLess = allowOneLessToggle
    ? controlledOneLess !== undefined
      ? controlledOneLess
      : internalOneLess
    : "";

  const setOneLessTeam = (team) => {
    if (onOneLessTeamChange) onOneLessTeamChange(team);
    else setInternalOneLess(team);
  };

  const labelsA = getFormationLabels(teamA);
  const labelsB = getFormationLabels(teamB);

  const liveAvgA = getTeamAvgRating(teamA, availablePlayers, labelsA);
  const liveAvgB = getTeamAvgRating(teamB, availablePlayers, labelsB);
  const formAdj = getKeyPlayerFormAdjustments(teamA, teamB, matchStatsData);

  // Man-down handicap: deduct 1 player's share (avg / pitchCount) from the short-handed side
  const pitchCount = Math.max(countActiveStarters(teamA), countActiveStarters(teamB), 7);
  const oneLessAdj = {
    penaltyA: activeOneLess === "A" && liveAvgA != null ? -(liveAvgA / pitchCount) : 0,
    penaltyB: activeOneLess === "B" && liveAvgB != null ? -(liveAvgB / pitchCount) : 0,
  };

  const liveOdds = calcMatchWinOdds(liveAvgA, liveAvgB, location, formAdj, oneLessAdj);

  const hasSavedOdds =
    !activeOneLess && savedOdds && savedOdds.teamA != null && savedOdds.teamB != null;

  const odds = hasSavedOdds
    ? {
        teamA: savedOdds.teamA,
        draw: savedOdds.draw ?? 0,
        teamB: savedOdds.teamB,
        isHome: liveOdds?.isHome ?? false,
        isAway: liveOdds?.isAway ?? false,
      }
    : liveOdds;

  const avgA = hasSavedOdds && savedOdds.avgA != null ? savedOdds.avgA : liveAvgA;
  const avgB = hasSavedOdds && savedOdds.avgB != null ? savedOdds.avgB : liveAvgB;
  const winner = parseScoreWinner(matchResult);

  if (!odds) return null;

  return (
    <div>
      <div className="match-odds-bar">
        <div className={`match-odds-item ${winner === "A" ? "is-winner" : ""}`}>
          <span className="match-odds-label">
            Team A Win {odds.isHome ? "🏠 " : odds.isAway ? "✈️ " : ""}
            {avgA != null ? `(Avg ${Number(avgA).toFixed(1)})` : ""}
            {activeOneLess === "A" ? " [-1]" : ""}
          </span>
          <span className="match-odds-value">{odds.teamA}%</span>
        </div>

        <div className={`match-odds-item draw ${winner === "D" ? "is-winner" : ""}`}>
          <span className="match-odds-label">Draw</span>
          <span className="match-odds-value">{odds.draw}%</span>
        </div>

        <div className={`match-odds-item ${winner === "B" ? "is-winner" : ""}`}>
          <span className="match-odds-label">
            Team B Win {avgB != null ? `(Avg ${Number(avgB).toFixed(1)})` : ""}
            {activeOneLess === "B" ? " [-1]" : ""}
          </span>
          <span className="match-odds-value">{odds.teamB}%</span>
        </div>
      </div>

      {allowOneLessToggle && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "6px",
            justifyContent: "center",
            alignItems: "center",
            marginTop: "8px",
            marginBottom: "6px",
          }}
        >
          <button
            type="button"
            onClick={() => setShowOneLessSelector((s) => !s)}
            style={{
              padding: "5px 12px",
              borderRadius: "999px",
              border: activeOneLess ? "1px solid #d97706" : "1px solid #cbd5e1",
              background: activeOneLess ? "#fef3c7" : "#f8fafc",
              color: activeOneLess ? "#b45309" : "#475569",
              fontSize: "12px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {activeOneLess
              ? `⚠️ Team ${activeOneLess} plays 1 less`
              : "⚠️ 1 Player Less?"}
          </button>

          {showOneLessSelector && (
            <>
              <button
                type="button"
                onClick={() => {
                  setOneLessTeam("A");
                  setShowOneLessSelector(false);
                }}
                style={{
                  padding: "5px 10px",
                  borderRadius: "6px",
                  border: activeOneLess === "A" ? "2px solid #dc2626" : "1px solid #cbd5e1",
                  background: activeOneLess === "A" ? "#fef2f2" : "#fff",
                  color: activeOneLess === "A" ? "#b91c1c" : "#334155",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Team A (-1)
              </button>

              <button
                type="button"
                onClick={() => {
                  setOneLessTeam("B");
                  setShowOneLessSelector(false);
                }}
                style={{
                  padding: "5px 10px",
                  borderRadius: "6px",
                  border: activeOneLess === "B" ? "2px solid #dc2626" : "1px solid #cbd5e1",
                  background: activeOneLess === "B" ? "#fef2f2" : "#fff",
                  color: activeOneLess === "B" ? "#b91c1c" : "#334155",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Team B (-1)
              </button>

              {activeOneLess && (
                <button
                  type="button"
                  onClick={() => {
                    setOneLessTeam("");
                    setShowOneLessSelector(false);
                  }}
                  style={{
                    padding: "5px 10px",
                    borderRadius: "6px",
                    border: "1px solid #cbd5e1",
                    background: "#f1f5f9",
                    color: "#475569",
                    fontSize: "12px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Reset (Even)
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default MatchWinOdds;