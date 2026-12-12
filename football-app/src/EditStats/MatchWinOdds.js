import React from "react";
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
  return null; // unknown position
}
const KEY_PLAYERS = ["Ryan", "Darren"];
const RECENT_MATCH_WINDOW = 5;
const MAX_FORM_BOOST = 2.0; // max effective rating boost per player in top form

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

/**
 * Calculates a recent goal-contribution form boost (0 to MAX_FORM_BOOST)
 * for a given player based on their latest matches in matchStatsData.
 */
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

  // 0 avg contributions -> 0 boost; >= 1.5 avg contributions per match -> full MAX_FORM_BOOST
  const normalized = Math.max(0, Math.min(1, avgContrib / 1.5));
  return Number((normalized * MAX_FORM_BOOST).toFixed(2));
}

const CHUN_TEAM_A_PENALTY = -1.5; // slightly lowers Team A effective rating when Chun is on Team A
const WOODY_TEAM_A_PENALTY = -1.5; // Woody penalty (same as Chun)
export function getKeyPlayerFormAdjustments(teamA, teamB, matchStatsData = []) {
  const ryanBoost = getPlayerContributionBoost("Ryan", matchStatsData);
  const darrenBoost = getPlayerContributionBoost("Darren", matchStatsData);

  const ryanOnA = isPlayerOnTeam(teamA, "Ryan");
  const ryanOnB = isPlayerOnTeam(teamB, "Ryan");
  const darrenOnA = isPlayerOnTeam(teamA, "Darren");
  const darrenOnB = isPlayerOnTeam(teamB, "Darren");
  const chunOnA = isPlayerOnTeam(teamA, "Chun");
  const woodyOnA = isPlayerOnTeam(teamA, "Woody"); // ← NEW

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
  const woodyAdjustment = woodyOnA ? WOODY_TEAM_A_PENALTY : 0; // ← NEW

  return {
    boostA: boostA + teamATilt + chunAdjustment + woodyAdjustment, // ← ADD woodyAdjustment
    boostB,
    ryanBoost,
    darrenBoost,
    chunOnA,
    woodyOnA, // ← NEW
    splitTeams: (ryanOnA && darrenOnB) || (ryanOnB && darrenOnA),
  };
}
/**
 * Calculates team average rating using position-group weighting.
 * GK 25% + DEF 25% + MID 25% + FWD 25%
 */
export function getTeamAvgRating(teamObj, availablePlayers = [], formationLabels = []) {
  if (!teamObj) return null;

  const playersArr = Array.isArray(teamObj.players)
    ? teamObj.players
    : Object.values(teamObj.players || {});
  const subsArr = Array.isArray(teamObj.subs)
    ? teamObj.subs
    : Object.values(teamObj.subs || {});

  // ── Build roster with position labels ──
  // Starting players use formationLabels (from FORMATIONS coords)
  // Subs are treated as MID (or use fallback)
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

  // ── Get rating for each player ──
  const getPlayerRating = (p) => {
    const target = p.Contributor.trim().toLowerCase();
    const prof = availablePlayers.find(
      (ap) => (ap.Contributor || "").trim().toLowerCase() === target
    );
    const val = prof?.overall ?? prof?.PAC ?? prof?.DIV ?? p.rating;
    const num = parseFloat(val);
    return isNaN(num) ? 70 : num;
  };

  // ── Group ratings by position group ──
  const groupRatings = { GK: [], DEF: [], MID: [], FWD: [], OTHER: [] };

  roster.forEach(({ player, position }) => {
    const rating = getPlayerRating(player);
    const group = getPositionGroup(position) || getPositionGroup(player.position) || "OTHER";
    groupRatings[group].push(rating);
  });

  // ── Subs: assign to whatever group has fewest players (or MID as default) ──
  // Actually, subs have position "SUB" which maps to null → "OTHER"
  // We'll spread subs evenly or put them in MID as fallback
  if (groupRatings.OTHER.length > 0) {
    // Move subs into MID as default
    groupRatings.MID.push(...groupRatings.OTHER);
    groupRatings.OTHER = [];
  }

  // ── Calculate weighted average ──
  let totalWeight = 0;
  let weightedSum = 0;

  const groups = ["GK", "DEF", "MID", "FWD"];
  groups.forEach((group) => {
    const ratings = groupRatings[group];
    if (ratings.length > 0) {
      const groupAvg = ratings.reduce((sum, r) => sum + r, 0) / ratings.length;
      weightedSum += groupAvg * GROUP_WEIGHT;
      totalWeight += GROUP_WEIGHT;
    }
  });

  // If some groups are empty, redistribute weight among existing groups
  if (totalWeight === 0) return null;
  return weightedSum / totalWeight;
}

// ── Home & away venues that adjust Team A's effective rating ──
const HOME_VENUES = ["跑馬地", "傑志"];
const AWAY_VENUES = ["櫻桃街", "顯田", "九龍仔", "曾大屋", "廣福球場"];
// ── Individual home (+) and away (-) rating adjustments per location ──
const VENUE_BOOSTS = {
  // Home venues (positive = higher Team A win %)
  "跑馬地": 1.3,
  "傑志": 1.2,
  "摩士": 1.1,
  "香港仔": 1.05,

  // Away venues (negative = lower Team A win %)
  "蒲崗村": -1.2,
  "櫻桃街": -1.2,
  "顯田": -1.4,
  "大坑東": -1.5,
  "九龍仔": -1.6,
  "曾大屋": -1.4,
  "馬鞍山游樂場": -1.5,
  "沙田運動場": -1.7,
  "夏鼎基": -1.4,
  "廣福球場": -1.5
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
 * Predicts Team A Win %, Draw %, and Team B Win % from average team ratings,
 * applying home-form boosts or away-form penalties based on venue.
 */
export function calcMatchWinOdds(avgA, avgB, location = "", formAdj = { boostA: 0, boostB: 0 }) {
  if (avgA == null || avgB == null) return null;
  const venueBoost = getVenueBoost(location);
  const effectiveAvgA = avgA + venueBoost + (formAdj.boostA || 0);
  const effectiveAvgB = avgB + (formAdj.boostB || 0);
  const diff = effectiveAvgA - effectiveAvgB;

  const rawA = 1 / (1 + Math.exp(-diff / 5.8));
  const rawB = 1 - rawA;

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
  };
}

/**
 * Parses a "X-Y" scoreline and returns "A", "B", "D", or null.
 */
export function parseScoreWinner(matchResult) {
  const parts = (matchResult || "").split("-").map((s) => parseInt(s.trim(), 10));
  if (parts.length !== 2 || isNaN(parts[0]) || isNaN(parts[1])) return null;
  if (parts[0] > parts[1]) return "A";
  if (parts[1] > parts[0]) return "B";
  return "D";
}

// ── Formation labels for each formation (from MatchLineup FORMATIONS) ──
const FORMATION_LABELS_MAP = {
  "4-4-2": ["GK", "LB", "CB", "CB", "RB", "LM", "CM", "CM", "RM", "ST", "ST"],
  "4-3-3": ["GK", "LB", "CB", "CB", "RB", "CDM", "CM", "CM", "LW", "ST", "RW"],
  "3-5-2": ["GK", "CB", "CB", "CB", "LWB", "CM", "CM", "CM", "RWB", "ST", "ST"],
  "4-2-3-1": ["GK", "LB", "CB", "CB", "RB", "CDM", "CDM", "LAM", "CAM", "RAM", "ST"],
  "3-2-1": ["GK", "LB", "CB", "RB", "LM", "RM", "ST"],
};

function getFormationLabels(teamObj) {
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
}) {
  const labelsA = getFormationLabels(teamA);
  const labelsB = getFormationLabels(teamB);

  const avgA = getTeamAvgRating(teamA, availablePlayers, labelsA);
  const avgB = getTeamAvgRating(teamB, availablePlayers, labelsB);
  const formAdj = getKeyPlayerFormAdjustments(teamA, teamB, matchStatsData);
  const odds = calcMatchWinOdds(avgA, avgB, location, formAdj);
  const winner = parseScoreWinner(matchResult);

  if (!odds) return null;

  return (
    <div className="match-odds-bar">
      <div className={`match-odds-item ${winner === "A" ? "is-winner" : ""}`}>
        <span className="match-odds-label">
  Team A Win {odds.isHome ? "🏠 " : odds.isAway ? "✈️ " : ""}
  {avgA != null ? `(Avg ${avgA.toFixed(1)})` : ""}
</span>
        <span className="match-odds-value">{odds.teamA}%</span>
      </div>

      <div className={`match-odds-item draw ${winner === "D" ? "is-winner" : ""}`}>
        <span className="match-odds-label">Draw</span>
        <span className="match-odds-value">{odds.draw}%</span>
      </div>

      <div className={`match-odds-item ${winner === "B" ? "is-winner" : ""}`}>
        <span className="match-odds-label">
          Team B Win {avgB != null ? `(Avg ${avgB.toFixed(1)})` : ""}
        </span>
        <span className="match-odds-value">{odds.teamB}%</span>
      </div>
    </div>
  );
}

export default MatchWinOdds;