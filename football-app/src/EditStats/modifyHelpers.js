import { formatStat } from "../githubAPI";

export const HOME_FILTER_GROUPS = ["Barry", "馬哲", "梁哥"];

export function normalizeName(name) {
  return (name || "").trim().toLowerCase();
}

export function normalizeDate(dateStr) {
  if (!dateStr) return "";
  if (dateStr.length === 10 && dateStr.includes("-")) return dateStr;
  const parts = dateStr.split("/");
  if (parts.length === 3) {
    return `${parts[2]}-${parts[0].padStart(2, "0")}-${parts[1].padStart(2, "0")}`;
  }
  return dateStr;
}

export function parseDate(dateStr) {
  if (!dateStr) return new Date(0);
  const parts = dateStr.split("/");
  if (parts.length === 3) return new Date(parts[2], parts[0] - 1, parts[1]);
  return new Date(dateStr);
}

export function getPartner(name) {
  const n = normalizeName(name);
  if (n === "ryan") return "Darren";
  if (n === "darren") return "Ryan";
  return null;
}

export function deriveOutcome(matchResult, team) {
  const parts = (matchResult || "").split("-").map((s) => parseInt(s.trim()));
  if (parts.length !== 2 || isNaN(parts[0]) || isNaN(parts[1])) return "";
  const [a, b] = parts;
  if (team === "A") return a > b ? "Win" : a < b ? "Loss" : "Draw";
  return b > a ? "Win" : b < a ? "Loss" : "Draw";
}

export function prevRatingOf(player, stat) {
  if (player && player.rating !== undefined && player.rating !== null && player.rating !== "") {
    return player.rating;
  }
  return stat ? parseFloat(stat.Rating) || "" : "";
}

export function getRatingColor(rating) {
  const r = parseFloat(rating);
  if (isNaN(r)) return "#9e9e9e";
  if (r >= 7.0) return "#16a34a";
  if (r >= 5.0) return "#ea580c";
  return "#dc2626";
}

export function getRatingBgColor(rating) {
  const r = parseFloat(rating);
  if (isNaN(r)) return "#e2e8f0";
  if (r >= 7) return "#22c55e";
  if (r >= 5) return "#eab308";
  return "#ef4444";
}

export function getWinLossLetter(winLoss) {
  const w = (winLoss || "").trim().toLowerCase();
  if (w === "win" || w === "w") return "W";
  if (w === "loss" || w === "lose" || w === "l") return "L";
  if (w === "draw" || w === "d") return "D";
  return "";
}

export function getFmRatingClass(rating, isMotm) {
  if (isMotm) return "motm";
  const r = parseFloat(rating);
  if (!isNaN(r) && r >= 7) return "good";
  return "";
}

export function splitSymbols(symbolStr) {
  if (!symbolStr) return [];
  const chars = [...symbolStr];
  const rows = [];
  const chunkSize = 5;
  for (let i = 0; i < chars.length; i += chunkSize) {
    rows.push(chars.slice(i, i + chunkSize));
  }
  return rows;
}

export function getTeamRoster(team) {
  if (!team) return [];
  return [
    ...(Array.isArray(team.players) ? team.players : Object.values(team.players || {})),
    ...(Array.isArray(team.subs) ? team.subs : []),
  ];
}

export function findLineupMatch(allLineups, match) {
  if (!Array.isArray(allLineups) || !match) return null;
  const normDate = normalizeDate(match.date);
  const normLoc = (match.location || "").trim().toLowerCase();
  const normTime = (match.time || "").trim().toLowerCase();

  return (
    allLineups.find(
      (l) =>
        normalizeDate(l.date) === normDate &&
        (l.location || "").trim().toLowerCase() === normLoc &&
        (l.time || "").trim().toLowerCase() === normTime
    ) ||
    allLineups.find(
      (l) =>
        normalizeDate(l.date) === normDate &&
        (l.location || "").trim().toLowerCase() === normLoc
    ) ||
    null
  );
}

export function findLineupPlayer(lineup, contributorName) {
  if (!lineup || !contributorName) return null;
  const target = normalizeName(contributorName);
  const teams = [lineup.teamA, lineup.teamB].filter(Boolean);
  for (const team of teams) {
    const me = getTeamRoster(team).find(
      (p) => p && p.Contributor && normalizeName(p.Contributor) === target
    );
    if (me) return me;
  }
  return null;
}

export function findLineupPlayerTeam(lineup, contributorName) {
  if (!lineup || !contributorName) return null;
  const target = normalizeName(contributorName);
  for (const [teamKey, team] of [
    ["A", lineup.teamA],
    ["B", lineup.teamB],
  ]) {
    if (!team) continue;
    if (getTeamRoster(team).some((p) => p && p.Contributor && normalizeName(p.Contributor) === target)) {
      return teamKey;
    }
  }
  return null;
}
export function normalizeMatchResult(val) {
  const s = (val || "").trim();
  if (!s || s === "-" || s === "—") return "";
  return s;
}
export function getMatchResultFromStats(lineup, matchStatsData) {
  if (!lineup) return "";
  const direct = normalizeMatchResult(lineup.matchResult);
  if (direct) return direct;

  const allPlayers = [
    ...getTeamRoster(lineup.teamA),
    ...getTeamRoster(lineup.teamB),
  ].filter((p) => p != null);

  for (const p of allPlayers) {
    const stat = getPlayerMatchStats(
      matchStatsData,
      p.Contributor,
      lineup.date,
      lineup.location,
      lineup.time
    );
    const res = normalizeMatchResult(stat?.["Match result"]);
    if (res) return res;
  }
  return "";
}
export function getPlayerMatchStats(matchStatsData, playerName, matchDate, matchLocation, matchTime) {
  if (!playerName || !matchStatsData.length) return null;
  const normDate = normalizeDate(matchDate);
  const targetName = normalizeName(playerName);
  const targetLoc = (matchLocation || "").trim().toLowerCase();
  const targetTime = (matchTime || "").trim().toLowerCase();

  return (
    matchStatsData.find(
      (s) =>
        normalizeName(s.Contributor) === targetName &&
        normalizeDate(s.Date) === normDate &&
        (s.Location || "").trim().toLowerCase() === targetLoc &&
        (s.Time || "").trim().toLowerCase() === targetTime
    ) || null
  );
}

export function buildResolvedMatch({ match, contributorName, allLineups, matchStatsData, pictureMap }) {
  const lineup = findLineupMatch(allLineups, match);
  const lp = findLineupPlayer(lineup, contributorName);
  const stat = getPlayerMatchStats(matchStatsData, contributorName, match.date, match.location, match.time);

  const lpGoal = parseInt(lp?.goal) || 0;
  const lpAssist = parseInt(lp?.assist) || 0;
  const lpLeft = parseInt(lp?.leftFoot) || 0;
  const lpRight = parseInt(lp?.rightFoot) || 0;
  const lpHead = parseInt(lp?.head) || 0;
  const lpOther = parseInt(lp?.other) || 0;
  const lpError = parseInt(lp?.error) || 0;
  const lpMotm = lp?.manOfTheMatch === true;

  const stGoal = stat ? parseFloat(stat.Goal) || 0 : 0;
  const stAssist = stat ? parseFloat(stat.Assist) || 0 : 0;
  const stLeft = stat ? parseFloat(stat["Left Foot"]) || 0 : 0;
  const stRight = stat ? parseFloat(stat["Right Foot"]) || 0 : 0;
  const stHead = stat ? parseFloat(stat.Head) || 0 : 0;
  const stOther = stat ? parseFloat(stat["Other body parts"]) || 0 : 0;
  const stError = stat ? parseInt(stat.Error) || 0 : 0;
  const stMotm = stat?.["Man of the Match"] === true;

  const hasLpStats = lp && (lpGoal || lpAssist || lpLeft || lpRight || lpHead || lpOther || lpError || lpMotm);

  const goal = hasLpStats ? lpGoal : stGoal;
  const assist = hasLpStats ? lpAssist : stAssist;
  const leftFoot = hasLpStats ? lpLeft : stLeft;
  const rightFoot = hasLpStats ? lpRight : stRight;
  const head = hasLpStats ? lpHead : stHead;
  const other = hasLpStats ? lpOther : stOther;
  const error = hasLpStats ? lpError : stError;
  const manOfTheMatch = hasLpStats ? lpMotm : stMotm;

  const goalContribution = goal + assist;
  const symbol = "⚽".repeat(goal) + "👟".repeat(assist);

  const assistRecipient = getPartner(contributorName) || "";
  const assistToCount =
    assistRecipient && assist > 0
      ? lp?.assistToCount ?? (stat ? parseFloat(stat["Assist to count"]) || 0 : assist)
      : 0;
  const assistTo = assistRecipient && assistToCount > 0 ? assistRecipient : "";

  return {
    date: match.date,
    location: match.location,
    time: match.time,
    contributorName,
    rating: lp?.rating ?? (stat ? parseFloat(stat.Rating) : ""),
    picture: pictureMap[normalizeName(contributorName)] || "",
    goalContribution,
    assist,
    goal,
    symbol,
    leftFoot,
    rightFoot,
    head,
    other,
    error,
    manOfTheMatch,
    matchResult: lineup?.matchResult || stat?.["Match result"] || "",
    winLoss: stat?.["Win/Loss?"] || "",
    season: stat?.Season || "",
    source: stat?.source || (lineup ? "Lineup only" : ""),
    assistTo,
    assistToCount,
    hasStats: !!stat,
    hasLineup: !!lineup,
  };
}

export function buildAllContributors({
  contributors,
  allLineups,
  allPredictedLineups = [],
  matchStatsData,
}) {
  const byName = new Map();
  const actualMatchKeys = new Set();

  const ensureEntry = (name) => {
    const key = normalizeName(name);
    if (!byName.has(key)) {
      byName.set(key, { name, matches: [] });
    }
    return byName.get(key);
  };

  const matchKey = (date, location) =>
    `${normalizeDate(date)}|${(location || "").trim().toLowerCase()}`;

  // 1. Actual lineups take priority
  allLineups.forEach((lineup) => {
    const lKey = matchKey(lineup.date, lineup.location);
    actualMatchKeys.add(lKey);

    const matchResult = getMatchResultFromStats(lineup, matchStatsData);

    const teams = [lineup.teamA, lineup.teamB].filter(Boolean);
    teams.forEach((team, teamIdx) => {
      const teamLetter = teamIdx === 0 ? "A" : "B";
      getTeamRoster(team).forEach((p) => {
        if (!p?.Contributor) return;
        const entry = ensureEntry(p.Contributor);
        const stat = getPlayerMatchStats(
          matchStatsData,
          p.Contributor,
          lineup.date,
          lineup.location,
          lineup.time
        );

        const lpGoal = parseInt(p.goal) || 0;
        const lpAssist = parseInt(p.assist) || 0;
        const lpLeft = parseInt(p.leftFoot) || 0;
        const lpRight = parseInt(p.rightFoot) || 0;
        const lpHead = parseInt(p.head) || 0;
        const lpOther = parseInt(p.other) || 0;
        const lpError = parseInt(p.error) || 0;
        const lpMotm = p.manOfTheMatch === true;

        const stGoal = stat ? parseFloat(stat.Goal) || 0 : 0;
        const stAssist = stat ? parseFloat(stat.Assist) || 0 : 0;
        const stMotm = stat?.["Man of the Match"] === true;

        const hasLpStats =
          lpGoal || lpAssist || lpLeft || lpRight || lpHead || lpOther || lpError || lpMotm;

        const goal = hasLpStats ? lpGoal : stGoal;
        const assist = hasLpStats ? lpAssist : stAssist;
        const manOfTheMatch = hasLpStats ? lpMotm : stMotm;
        const rating = p.rating ?? (stat ? parseFloat(stat.Rating) : "");

        let winLoss = deriveOutcome(matchResult, teamLetter);
        if (!winLoss && stat) {
          winLoss = stat["Win/Loss?"] || "";
        }

        const existingIdx = entry.matches.findIndex(
          (existing) => matchKey(existing.date, existing.location) === lKey
        );
        const record = {
          date: lineup.date,
          location: lineup.location,
          time: lineup.time,
          rating,
          matchResult,
          winLoss,
          goalContribution: goal + assist,
          assist,
          symbol: "⚽".repeat(goal) + "👟".repeat(assist),
          manOfTheMatch,
          isLineupOnly: true,
          isPredictedOnly: false,
        };
        if (existingIdx === -1) entry.matches.push(record);
        else entry.matches[existingIdx] = record;
      });
    });
  });

  // 2. Stats-only matches (no actual lineup)
  contributors.forEach((contributor) => {
    const entry = ensureEntry(contributor.name);

    contributor.matches.forEach((m) => {
      const mKey = matchKey(m.date, m.location);
      if (actualMatchKeys.has(mKey)) return;

      const alreadyHas = entry.matches.some(
        (existing) => matchKey(existing.date, existing.location) === mKey
      );
      if (alreadyHas) return;

      entry.matches.push({
        ...m,
        matchResult: normalizeMatchResult(m.matchResult),
        isPredictedOnly: false,
      });
    });
  });

  // 3. Predicted-only matches (only added when neither actual lineup nor stats exist)
  allPredictedLineups.forEach((pred) => {
    const pKey = matchKey(pred.date, pred.location);
    if (actualMatchKeys.has(pKey)) return;

    [pred.teamA, pred.teamB].filter(Boolean).forEach((team) => {
      getTeamRoster(team).forEach((p) => {
        if (!p?.Contributor) return;
        const entry = ensureEntry(p.Contributor);
        const alreadyHas = entry.matches.some(
          (existing) => matchKey(existing.date, existing.location) === pKey
        );
        if (alreadyHas) return;

        entry.matches.push({
          date: pred.date,
          location: pred.location,
          time: pred.time,
          rating: "",
          matchResult: "Predicted",
          winLoss: "",
          goalContribution: 0,
          assist: 0,
          symbol: "",
          manOfTheMatch: false,
          isPredictedOnly: true,
        });
      });
    });
  });

  return Array.from(byName.values()).sort((a, b) => {
    const rank = (n) => {
      const l = n.toLowerCase();
      if (l === "ryan") return 0;
      if (l === "darren") return 1;
      return 2;
    };
    const ra = rank(a.name);
    const rb = rank(b.name);
    if (ra !== rb) return ra - rb;
    return a.name.localeCompare(b.name, "zh-Hant");
  });
}
export function clonePredictedToActualLineup(predictedLineup, existingActual = null) {
  if (!predictedLineup) return null;

  const mapTeam = (teamObj) => {
    const formation = teamObj?.formation || "4-4-2";
    const expectedCount = formation === "3-2-1" ? 7 : 11;
    const rawPlayers = Array.isArray(teamObj?.players) ? teamObj.players : [];
    const rawSubs = Array.isArray(teamObj?.subs) ? teamObj.subs : [];

    const toActualPlayer = (p) => {
      if (!p || !p.Contributor) return null;
      return {
        Contributor: p.Contributor,
        picture: p.picture || "",
        rating: p.rating ?? "",
        goal: p.goal ?? 0,
        assist: p.assist ?? 0,
        error: p.error ?? 0,
        ownGoal: p.ownGoal ?? 0,
        leftFoot: p.leftFoot ?? 0,
        rightFoot: p.rightFoot ?? 0,
        head: p.head ?? 0,
        other: p.other ?? 0,
        manOfTheMatch: p.manOfTheMatch === true,
        assistTo: p.assistTo ?? "",
        assistToCount: p.assistToCount ?? 0,
      };
    };

    const players = Array.from({ length: expectedCount }, (_, i) => toActualPlayer(rawPlayers[i]));
    const subs = Array.from({ length: 4 }, (_, i) => toActualPlayer(rawSubs[i]));

    return { formation, players, subs };
  };

  // Inside clonePredictedToActualLineup return object:
return {
  date: existingActual?.date || predictedLineup.date,
  location: existingActual?.location || predictedLineup.location,
  time: existingActual?.time || predictedLineup.time,
  matchType: predictedLineup.matchType || existingActual?.matchType || "11v11",
  matchResult: existingActual?.matchResult ?? "",
  oneLessTeam: existingActual?.oneLessTeam || "",
  teamA: mapTeam(predictedLineup.teamA),
  teamB: mapTeam(predictedLineup.teamB),
};
}
export function enrichLineupWithMotm(lineup, matchStatsData) {
  if (!lineup) return lineup;
  const enriched = JSON.parse(JSON.stringify(lineup));
  ["teamA", "teamB"].forEach((team) => {
    ["players", "subs"].forEach((key) => {
      if (Array.isArray(enriched[team]?.[key])) {
        enriched[team][key] = enriched[team][key].map((player) => {
          if (!player) return null;
          const stat = getPlayerMatchStats(
            matchStatsData,
            player.Contributor,
            enriched.date,
            enriched.location,
            enriched.time
          );
          return {
            ...player,
            isMotm:
              player.manOfTheMatch != null
                ? player.manOfTheMatch === true
                : stat
                ? stat["Man of the Match"] === true
                : false,
            goals:
              player.goal != null
                ? parseInt(player.goal) || 0
                : stat
                ? parseInt(stat.Goal) || 0
                : 0,
            assists:
              player.assist != null
                ? parseInt(player.assist) || 0
                : stat
                ? parseInt(stat.Assist) || 0
                : 0,
          };
        });
      }
    });
  });
  return enriched;
}

export function calcTeamAverage(teamObj) {
  if (!teamObj) return null;
  const playersArr = Array.isArray(teamObj.players)
    ? teamObj.players
    : Object.values(teamObj.players || {});
  const subsArr = Array.isArray(teamObj.subs)
    ? teamObj.subs
    : Object.values(teamObj.subs || {});
  const ratings = [...playersArr, ...subsArr]
    .filter((p) => p && p.rating != null)
    .map((p) => parseFloat(p.rating))
    .filter((r) => !isNaN(r));
  if (ratings.length === 0) return null;
  return (ratings.reduce((sum, r) => sum + r, 0) / ratings.length).toFixed(1);
}

export function getSeasonSummary(matchStatsData, playerName) {
  const name = normalizeName(playerName);
  const matches = matchStatsData.filter((s) => normalizeName(s.Contributor) === name);
  const goals = matches.reduce((sum, s) => sum + (parseFloat(s.Goal) || 0), 0);
  const assists = matches.reduce((sum, s) => sum + (parseFloat(s.Assist) || 0), 0);
  const motmCount = matches.filter((s) => s["Man of the Match"] === true).length;
  const ratings = matches.map((s) => parseFloat(s.Rating)).filter((r) => !isNaN(r));
  const avgRating =
    ratings.length > 0
      ? (ratings.reduce((s, r) => s + r, 0) / ratings.length).toFixed(1)
      : null;
  return { goals, assists, motmCount, avgRating, matchCount: matches.length };
}

export function getPlayerAttributes(availablePlayers, playerName) {
  const name = normalizeName(playerName);
  const player = availablePlayers.find((p) => normalizeName(p.Contributor) === name);
  if (!player) return null;
  return [
    { label: "PAC", value: player.PAC ?? player.pace },
    { label: "SHO", value: player.SHO ?? player.shooting },
    { label: "PAS", value: player.PAS ?? player.passing },
    { label: "DRI", value: player.DRI ?? player.dribbling },
    { label: "DEF", value: player.DEF ?? player.defending },
    { label: "PHY", value: player.PHY ?? player.physical },
  ].filter((a) => a.value != null);
}

export function getRecentForm(matchStatsData, playerName) {
  const name = normalizeName(playerName);
  return matchStatsData
    .filter((s) => normalizeName(s.Contributor) === name)
    .sort((a, b) => parseDate(b.Date) - parseDate(a.Date))
    .slice(0, 5);
}

export function sanitizeTeamForSave(teamObj) {
  if (!teamObj) {
    return { formation: "4-4-2", players: Array(11).fill(null), subs: Array(4).fill(null) };
  }
  const cleanPlayer = (p) => {
    if (!p) return null;
    return {
      ...p,
      rating: parseFloat(p.rating) || 0,
      manOfTheMatch: p.manOfTheMatch === true,
    };
  };
  const cleanPlayers = (teamObj.players || []).map(cleanPlayer);
  const cleanSubs = (teamObj.subs || []).map(cleanPlayer);
  while (cleanSubs.length < 4) cleanSubs.push(null);
  return {
    formation: teamObj.formation || "4-4-2",
    players: cleanPlayers.slice(0, 11),
    subs: cleanSubs.slice(0, 4),
  };
}

export function buildStatRecordsForSave(payload) {
  const statRecords = [];
  ["teamA", "teamB"].forEach((teamKey) => {
    const team = payload[teamKey];
    const teamLetter = teamKey === "teamA" ? "A" : "B";
    const teamOutcome = deriveOutcome(payload.matchResult, teamLetter);
    [...(team?.players || []), ...(team?.subs || [])].forEach((p) => {
      if (!p?.Contributor) return;
      statRecords.push(
        formatStat({
          Date: payload.date,
          Contributor: p.Contributor,
          Rating: p.rating ?? 0,
          Location: payload.location,
          Time: payload.time,
          MatchResult: payload.matchResult ?? "",
          WinLoss: teamOutcome,
          Goal: p.goal ?? 0,
          Assist: p.assist ?? 0,
          LeftFoot: p.leftFoot ?? 0,
          RightFoot: p.rightFoot ?? 0,
          Head: p.head ?? 0,
          OtherBodyParts: p.other ?? 0,
          OwnGoal: p.ownGoal ?? 0,
          Error: p.error ?? 0,
          ManOfTheMatch: p.manOfTheMatch === true,
          AssistTo:
            getPartner(p.Contributor) && (p.assistToCount ?? 0) > 0
              ? p.assistToCount ?? 0
              : 0,
          source: "Edit Match Report",
        })
      );
    });
  });
  return statRecords;
}