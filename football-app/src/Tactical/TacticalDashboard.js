import React, { useState, useEffect, useMemo, useRef } from "react";
import MatchLineup from "../EditStats/MatchLineup";
import MatchWinOdds, {
  calcMatchWinOdds,
  getFormationLabels,
  getKeyPlayerFormAdjustments,
  getTeamAvgRating,
} from "../EditStats/MatchWinOdds";
import "./TacticalDashboard.css";
import { readFromGitHub, writeToGitHub, formatStat, FILES } from "../githubAPI";

// ── Formation player counts ──
const FORMATION_COUNTS = {
  "4-4-2": 11,
  "4-3-3": 11,
  "3-5-2": 11,
  "4-2-3-1": 11,
  "3-2-1": 7,
};
const getPlayersCount = (f) => FORMATION_COUNTS[f] ?? 11;

function StatStepper({ label, value, onChange, max = 99 }) {
  const num = parseInt(value) || 0;
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 0" }}>
      <span style={{ fontSize: "13px", fontWeight: 600, color: "#475569" }}>{label}</span>
      <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
        <button
          type="button"
          onClick={() => onChange(Math.max(0, num - 1))}
          style={{ width: "32px", height: "32px", border: "1px solid #cbd5e1", borderRadius: "6px", background: "#f8fafc", fontSize: "16px", cursor: "pointer" }}
        >
          −
        </button>
        <input
          type="text"
          inputMode="numeric"
          value={value ?? 0}
          onChange={(e) => onChange(Math.min(max, parseInt(e.target.value.replace(/\D/g, "")) || 0))}
          style={{ width: "48px", height: "32px", textAlign: "center", border: "1px solid #cbd5e1", borderRadius: "6px", boxSizing: "border-box" }}
        />
        <button
          type="button"
          onClick={() => onChange(Math.min(max, num + 1))}
          style={{ width: "32px", height: "32px", border: "1px solid #cbd5e1", borderRadius: "6px", background: "#f8fafc", fontSize: "16px", cursor: "pointer" }}
        >
          +
        </button>
      </div>
    </div>
  );
}

function ScorelineInput({ value, onChange }) {
  const parts = (value || "").split("-");
  const us = parts[0] ?? "";
  const them = parts[1] ?? "";
  const setSide = (side, raw) => {
    const clean = raw.replace(/\D/g, "");
    onChange(`${side === "us" ? clean : us}-${side === "them" ? clean : them}`);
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
          style={{ width: "30px", height: "30px", border: "1px solid #cbd5e1", borderRadius: "6px", background: "#f8fafc", fontSize: "16px", cursor: "pointer" }}
        >
          −
        </button>
        <input
          type="text"
          inputMode="numeric"
          value={val}
          onChange={(e) => setSide(side, e.target.value)}
          style={{ width: "44px", height: "34px", textAlign: "center", border: "1px solid #cbd5e1", borderRadius: "6px", fontWeight: 700, fontSize: "16px", boxSizing: "border-box" }}
        />
        <button
          type="button"
          onClick={() => bump(side, 1)}
          style={{ width: "30px", height: "30px", border: "1px solid #cbd5e1", borderRadius: "6px", background: "#f8fafc", fontSize: "16px", cursor: "pointer" }}
        >
          +
        </button>
      </div>
    </div>
  );
  return (
    <div className="td-field">
      <label>⚽ Match Result (Team A – Team B)</label>
      <div style={{ display: "flex", gap: "10px", alignItems: "center", justifyContent: "center" }}>
        <Side side="us" tag="TEAM A" val={us} />
        <span style={{ fontSize: "22px", fontWeight: 700, color: "#334155" }}>–</span>
        <Side side="them" tag="TEAM B" val={them} />
      </div>
    </div>
  );
}

function CalendarPicker({ value, onChange }) {
  const parts = (value || "").split("/").map(Number);
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(parts[2] && !isNaN(parts[2]) ? parts[2] : new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(
    parts[0] && !isNaN(parts[0]) ? parts[0] - 1 : new Date().getMonth()
  );

  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();

  const prevMonth = () => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear((y) => y - 1); }
    else setViewMonth((m) => m - 1);
  };
  const nextMonth = () => {
    if (viewMonth === 11) { setViewMonth(0); setViewYear((y) => y + 1); }
    else setViewMonth((m) => m + 1);
  };

  const selectDay = (day) => {
    onChange(`${viewMonth + 1}/${day}/${viewYear}`);
    setOpen(false);
  };

  const selParts = (value || "").split("/").map(Number);
  const selMatch = (day) =>
    selParts[0] === viewMonth + 1 && selParts[1] === day && selParts[2] === viewYear;

  const blanks = Array(firstWeekday).fill(null);
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  return (
    <div className="td-field" style={{ position: "relative" }}>
      <label>📅 Match Date</label>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        style={{
          width: "100%", padding: "12px 14px", borderRadius: "8px", border: "1px solid #cbd5e1",
          background: "#f8fafc", fontSize: "15px", fontFamily: "'Barlow', sans-serif",
          color: value ? "#0f172a" : "#94a3b8", textAlign: "left", cursor: "pointer", boxSizing: "border-box",
        }}
      >
        {value || "Tap to pick a date"}
      </button>

      {open && (
        <div style={{
          position: "absolute", top: "100%", left: 0, zIndex: 5000,
          background: "#fff", border: "1px solid #e2e8f0", borderRadius: "12px",
          boxShadow: "0 12px 32px rgba(0,0,0,0.18)", padding: "12px",
          width: "280px", marginTop: "6px",
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
            <button type="button" onClick={prevMonth} style={{ border: "none", background: "none", fontSize: "18px", cursor: "pointer", color: "#475569", padding: "4px 8px" }}>◀</button>
            <span style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 600, fontSize: "14px", color: "#1e293b" }}>
              {monthNames[viewMonth]} {viewYear}
            </span>
            <button type="button" onClick={nextMonth} style={{ border: "none", background: "none", fontSize: "18px", cursor: "pointer", color: "#475569", padding: "4px 8px" }}>▶</button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: "2px", marginBottom: "4px" }}>
            {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
              <div key={d} style={{ textAlign: "center", fontSize: "10px", fontWeight: 700, color: "#94a3b8", padding: "4px 0" }}>
                {d}
              </div>
            ))}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: "2px" }}>
            {blanks.map((_, i) => <div key={`b-${i}`} />)}
            {days.map((day) => {
              const selected = selMatch(day);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => selectDay(day)}
                  style={{
                    height: "34px", border: selected ? "none" : "1px solid transparent",
                    borderRadius: "8px", fontSize: "13px", fontWeight: selected ? 700 : 500,
                    cursor: "pointer",
                    background: selected ? "#2563eb" : "#f8fafc",
                    color: selected ? "#fff" : "#334155",
                  }}
                >
                  {day}
                </button>
              );
            })}
          </div>
          <div style={{ textAlign: "center", marginTop: "8px" }}>
            <button
              type="button"
              onClick={() => setOpen(false)}
              style={{ border: "none", background: "#f1f5f9", borderRadius: "6px", padding: "6px 16px", fontSize: "12px", fontWeight: 600, color: "#475569", cursor: "pointer" }}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function deriveOutcome(matchResult, team) {
  const parts = (matchResult || "").split("-").map((s) => parseInt(s.trim()));
  if (parts.length !== 2 || isNaN(parts[0]) || isNaN(parts[1])) return "";
  const [a, b] = parts;
  if (team === "A") return a > b ? "Win" : a < b ? "Loss" : "Draw";
  return b > a ? "Win" : b < a ? "Loss" : "Draw";
}

const MAX_SUBS = 4;

function TacticalDashboard() {
  const GITHUB_OWNER = "ryanhui0410";
  const GITHUB_REPO = "football";
  const IMAGES_API_URL = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/football-app/public/images`;

  const [history, setHistory] = useState({ contributors: [], locations: [], times: [], sources: [] });
  const [matchStatsData, setMatchStatsData] = useState([]);
  const [allLineups, setAllLineups] = useState([]);
  const [allPredictedLineups, setAllPredictedLineups] = useState([]);
  const [availablePlayers, setAvailablePlayers] = useState([]);
  const [matchDetails, setMatchDetails] = useState({ Date: "", Location: "", Time: "", MatchResult: "" });
  const [lineupMode, setLineupMode] = useState("actual"); // "actual" | "predicted"
  const [lineupData, setLineupData] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [slotToEdit, setSlotToEdit] = useState(null);
  const [pictureMap, setPictureMap] = useState({});
  const [playerStats, setPlayerStats] = useState({});
  const [slotStats, setSlotStats] = useState(null);
  const [matchType, setMatchType] = useState("11v11");

  const [addPlayerMode, setAddPlayerMode] = useState("name");
  const [playerSearchText, setPlayerSearchText] = useState("");
  const [playerFilterGroup, setPlayerFilterGroup] = useState("All");
  const ratingSectionRef = useRef(null);
const modalActionsRef = useRef(null);
  const getPicture = (name) =>
    name ? pictureMap[name.trim().toLowerCase()] || null : null;

  const getPartner = (name) => {
    const n = (name || "").trim().toLowerCase();
    if (n === "ryan") return "Darren";
    if (n === "darren") return "Ryan";
    return null;
  };

  const getLayoutType = () => {
    const isPortrait = window.innerHeight > window.innerWidth;
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (isPortrait && w <= 850) return "vertical";
    if (!isPortrait && w <= 1024 && h <= 500) return "landscape";
    return "horizontal";
  };

  const [layout, setLayout] = useState(getLayoutType());

  useEffect(() => {
    const handleResize = () => setLayout(getLayoutType());
    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("orientationchange", handleResize);
    };
  }, []);

  useEffect(() => {
    const loadData = async () => {
      try {
        const [statsData, lineups, predictedLineups, players, imageFiles] = await Promise.all([
          readFromGitHub(FILES.stats),
          readFromGitHub(FILES.lineups),
          readFromGitHub(FILES.predictedLineups).catch(() => []),
          readFromGitHub(FILES.playerAttributes),
          fetch(`${IMAGES_API_URL}?t=${Date.now()}`).then((res) => (res.ok ? res.json() : [])),
        ]);

        const stats = Array.isArray(statsData) ? statsData : [];
        setMatchStatsData(stats);
        setHistory({
          contributors: [...new Set(stats.map((d) => d.Contributor).filter(Boolean))],
          locations: [...new Set(stats.map((d) => d.Location).filter(Boolean))],
          times: [...new Set(stats.map((d) => d.Time).filter(Boolean))],
          sources: [...new Set(stats.map((d) => d.source).filter(Boolean))],
        });
        setAllLineups(Array.isArray(lineups) ? lineups : []);
        setAllPredictedLineups(Array.isArray(predictedLineups) ? predictedLineups : []);
        setAvailablePlayers(Array.isArray(players) ? players : []);

        if (Array.isArray(imageFiles)) {
          const map = {};
          imageFiles
            .filter((f) => /\.(jpe?g|png)$/i.test(f.name))
            .forEach((f) => {
              map[f.name.replace(/\.(jpe?g|png)$/i, "").toLowerCase()] = f.download_url;
            });
          setPictureMap(map);
        }
      } catch (err) {
        console.error("Failed to fetch initial data", err);
      }
    };
    loadData();
  }, []);

  const filterGroups = useMemo(() => {
    const groups = new Set();
    availablePlayers.forEach((p) => {
      const g = (p.filterGroup || "").trim();
      if (g) groups.add(g);
    });
    const preferredOrder = ["The Bros", "Barry", "馬哲", "梁哥"];
    const sorted = [...groups];
    sorted.sort((a, b) => {
      const ia = preferredOrder.indexOf(a);
      const ib = preferredOrder.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
    return sorted;
  }, [availablePlayers]);

  const filteredAvailablePlayers = useMemo(() => {
    let list = [...availablePlayers];

    if (playerFilterGroup !== "All") {
      list = list.filter((p) => (p.filterGroup || "").trim() === playerFilterGroup);
    }

    if (playerSearchText.trim()) {
      const search = playerSearchText.trim().toLowerCase();
      list = list.filter((p) => (p.Contributor || "").toLowerCase().includes(search));
    }

    list.sort((a, b) => {
      const rank = (n) => {
        const l = (n || "").toLowerCase();
        if (l === "ryan") return 0;
        if (l === "darren") return 1;
        return 2;
      };
      const ra = rank(a.Contributor);
      const rb = rank(b.Contributor);
      if (ra !== rb) return ra - rb;
      return (a.Contributor || "").localeCompare(b.Contributor || "");
    });

    return list;
  }, [availablePlayers, playerFilterGroup, playerSearchText]);

  useEffect(() => {
    if (!matchDetails.Date) {
      setLineupData(null);
      return;
    }

    const sourceList = lineupMode === "predicted" ? allPredictedLineups : allLineups;
    const existing = sourceList.find(
      (l) =>
        (l.date || "").trim() === matchDetails.Date.trim() &&
        (l.location || "").trim() === matchDetails.Location.trim() &&
        (l.time || "").trim() === matchDetails.Time.trim()
    );

    setLineupData((prev) => {
      if (
        prev &&
        prev._mode === lineupMode &&
        prev.date === matchDetails.Date &&
        prev.location === matchDetails.Location &&
        prev.time === matchDetails.Time
      ) {
        return prev;
      }
      if (existing) {
        if (existing.matchType) setMatchType(existing.matchType);
        return { ...JSON.parse(JSON.stringify(existing)), _mode: lineupMode };
      }
      const defaultFormation = matchType === "7v7" ? "3-2-1" : "4-4-2";
      const count = matchType === "7v7" ? 7 : 11;
      return {
  _mode: lineupMode,
  date: matchDetails.Date,
  location: matchDetails.Location,
  time: matchDetails.Time,
  oneLessTeam: "",
  teamA: { formation: defaultFormation, players: Array(count).fill(null), subs: Array(MAX_SUBS).fill(null) },
  teamB: { formation: defaultFormation, players: Array(count).fill(null), subs: Array(MAX_SUBS).fill(null) },
};
    });
  }, [
    matchDetails.Date,
    matchDetails.Location,
    matchDetails.Time,
    lineupMode,
    allLineups,
    allPredictedLineups,
    matchType,
  ]);

  const handleChange = (e) => {
    setMatchDetails({ ...matchDetails, [e.target.name]: e.target.value });
  };

  const handleMatchTypeChange = (newType) => {
    setMatchType(newType);
    const defaultFormation = newType === "7v7" ? "3-2-1" : "4-4-2";
    const count = newType === "7v7" ? 7 : 11;

    setLineupData((prev) => {
      if (!prev) return prev;
      const resizePlayers = (arr) => {
        const current = Array.isArray(arr) ? arr : [];
        const resized = current.slice(0, count);
        while (resized.length < count) resized.push(null);
        return resized;
      };
      return {
        ...prev,
        teamA: {
          ...prev.teamA,
          formation: defaultFormation,
          players: resizePlayers(prev.teamA?.players),
        },
        teamB: {
          ...prev.teamB,
          formation: defaultFormation,
          players: resizePlayers(prev.teamB?.players),
        },
      };
    });
  };

  const handleSelectPlayer = (selected) => {
  if (!selected) {
    setSlotToEdit((prev) => ({ ...prev, player: null }));
    if (slotToEdit?.player?.Contributor) {
      setPlayerStats((prev) => {
        const next = { ...prev };
        delete next[slotToEdit.player.Contributor];
        return next;
      });
    }
    setSlotStats(null);
  } else {
    setSlotToEdit((prev) => ({
      ...prev,
      player: {
        Contributor: selected.Contributor,
        picture: getPicture(selected.Contributor) || `/${selected.Contributor}.jpeg`,
        rating: prev.player?.rating !== undefined ? prev.player.rating : "",
      },
    }));
    const saved = playerStats[selected.Contributor] || {};
    setSlotStats({
      Goal: saved.Goal ?? 0,
      Assist: saved.Assist ?? 0,
      LeftFoot: saved.LeftFoot ?? 0,
      RightFoot: saved.RightFoot ?? 0,
      Head: saved.Head ?? 0,
      OtherBodyParts: saved.OtherBodyParts ?? 0,
      Error: saved.Error ?? 0,
      ManOfTheMatch: saved.ManOfTheMatch ?? false,
      AssistTo: saved.AssistTo ?? 0,
      OwnGoal: saved.OwnGoal ?? 0,
    });

    if (addPlayerMode === "photo") {
      setTimeout(() => {
        if (lineupMode === "actual" && ratingSectionRef.current) {
          ratingSectionRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
        } else if (lineupMode === "predicted" && modalActionsRef.current) {
          modalActionsRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
        }
      }, 150);
    }
  }
};
  const handleRemoveSlot = () => {
  if (!slotToEdit) return;
  const { team, idx, player } = slotToEdit;
  const teamKey = team === "A" ? "teamA" : "teamB";
  const isSub = typeof idx === "string" && idx.startsWith("sub");

  setLineupData((prev) => {
    if (!prev) return prev;
    const newLineup = JSON.parse(JSON.stringify(prev));
    if (isSub) {
      const subIdx = parseInt(idx.replace("sub", ""), 10);
      if (!Array.isArray(newLineup[teamKey].subs) || newLineup[teamKey].subs.length < MAX_SUBS) {
        const old = Array.isArray(newLineup[teamKey].subs) ? newLineup[teamKey].subs : [];
        newLineup[teamKey].subs = [
          ...old,
          ...Array(MAX_SUBS - old.length).fill(null),
        ].slice(0, MAX_SUBS);
      }
      newLineup[teamKey].subs[subIdx] = null;
    } else {
      const count = getPlayersCount(newLineup[teamKey]?.formation);
      if (!Array.isArray(newLineup[teamKey].players)) {
        newLineup[teamKey].players = Array(count).fill(null);
      }
      newLineup[teamKey].players[idx] = null;
    }
    return newLineup;
  });

  if (player?.Contributor) {
    setPlayerStats((prev) => {
      const next = { ...prev };
      delete next[player.Contributor];
      return next;
    });
  }

  setSlotToEdit(null);
  setSlotStats(null);
  setAddPlayerMode("name");
  setPlayerSearchText("");
  setPlayerFilterGroup("All");
};
  const handleSavePredictedLineup = async () => {
    if (!matchDetails.Date || !matchDetails.Location || !matchDetails.Time) {
      setMessage("⚠️ Please fill in Date, Location, and Time before saving.");
      setTimeout(() => setMessage(""), 3000);
      return;
    }

    setSaving(true);

    const sanitizePredictedTeam = (teamObj) => {
      const formation = teamObj?.formation || (matchType === "7v7" ? "3-2-1" : "4-4-2");
      const count = getPlayersCount(formation);
      const labels = getFormationLabels({ formation });

      if (!teamObj) {
        return { formation, players: Array(count).fill(null), subs: Array(MAX_SUBS).fill(null) };
      }

      const cleanStarter = (p, idx) => {
        if (!p || !p.Contributor) return null;
        return {
          Contributor: p.Contributor,
          position: p.position || labels[idx] || "",
          slotIndex: idx,
          picture: p.picture || getPicture(p.Contributor) || "",
        };
      };

      const cleanSub = (p, idx) => {
        if (!p || !p.Contributor) return null;
        return {
          Contributor: p.Contributor,
          position: "SUB",
          slotIndex: idx,
          picture: p.picture || getPicture(p.Contributor) || "",
        };
      };

      const starters = Array.from({ length: count }, (_, idx) =>
        cleanStarter((teamObj.players || [])[idx], idx)
      );
      const subs = Array.from({ length: MAX_SUBS }, (_, idx) =>
        cleanSub((teamObj.subs || [])[idx], idx)
      );

      return { formation, players: starters, subs };
    };

    const teamA = sanitizePredictedTeam(lineupData?.teamA);
    const teamB = sanitizePredictedTeam(lineupData?.teamB);

    const avgA = getTeamAvgRating(teamA, availablePlayers, getFormationLabels(teamA));
    const avgB = getTeamAvgRating(teamB, availablePlayers, getFormationLabels(teamB));
    const formAdj = getKeyPlayerFormAdjustments(teamA, teamB, matchStatsData);
    const odds = calcMatchWinOdds(avgA, avgB, matchDetails.Location, formAdj);

        const payload = {
      date: matchDetails.Date,
      location: matchDetails.Location,
      time: matchDetails.Time,
      matchResult: matchDetails.MatchResult ?? "",
      matchType,
      oneLessTeam:
        lineupData?.oneLessTeam === "A" || lineupData?.oneLessTeam === "B"
          ? lineupData.oneLessTeam
          : "",
      teamA: sanitizePredictedTeam(lineupData.teamA),   // ← was sanitizeTeam
      teamB: sanitizePredictedTeam(lineupData.teamB),   // ← was sanitizeTeam
    };

    try {
      setMessage("🔮 Saving predicted lineup to GitHub...");
      const existing = await readFromGitHub(FILES.predictedLineups).catch(() => []);
      const arr = Array.isArray(existing) ? existing : [];
      const idx = arr.findIndex(
        (l) =>
          (l.date || "").trim() === payload.date &&
          (l.location || "").trim() === payload.location &&
          (l.time || "").trim() === payload.time
      );
      if (idx === -1) arr.push(payload);
      else arr[idx] = payload;

      await writeToGitHub(
        FILES.predictedLineups,
        arr,
        `Save predicted lineup for ${payload.date}`
      );
      setAllPredictedLineups(arr);
      setMessage("✅ Predicted lineup & win odds saved to predicted_lineups.json!");
    } catch (err) {
      setMessage(`❌ Save failed: ${err.message}`);
      setTimeout(() => setMessage(""), 6000);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveLineup = async () => {
    if (lineupMode === "predicted") {
      return handleSavePredictedLineup();
    }

    if (!matchDetails.Date || !matchDetails.Location || !matchDetails.Time) {
      setMessage("⚠️ Please fill in Date, Location, and Time before saving.");
      setTimeout(() => setMessage(""), 3000);
      return;
    }

    setSaving(true);

    const sanitizeTeam = (teamObj) => {
      const formation = teamObj?.formation || (matchType === "7v7" ? "3-2-1" : "4-4-2");
      const count = getPlayersCount(formation);
      if (!teamObj) return { formation, players: Array(count).fill(null), subs: Array(MAX_SUBS).fill(null) };
      const cleanPlayer = (p) => {
        if (!p) return null;
        const s = playerStats[p.Contributor] || {};
        const partner = getPartner(p.Contributor);
        const assistToCount = partner ? p.assistToCount ?? (parseInt(s.AssistTo) || 0) : 0;
        return {
          Contributor: p.Contributor,
          rating: parseFloat(p.rating) || 0,
          goal: p.goal ?? s.Goal ?? 0,
          assist: p.assist ?? s.Assist ?? 0,
          leftFoot: p.leftFoot ?? s.LeftFoot ?? 0,
          rightFoot: p.rightFoot ?? s.RightFoot ?? 0,
          head: p.head ?? s.Head ?? 0,
          other: p.other ?? s.OtherBodyParts ?? 0,
          ownGoal: p.ownGoal ?? s.OwnGoal ?? 0,
          error: p.error ?? s.Error ?? 0,
          manOfTheMatch: p.manOfTheMatch ?? !!s.ManOfTheMatch,
          assistTo: partner && assistToCount > 0 ? partner : "",
          assistToCount,
        };
      };
      return {
        formation,
        players: (teamObj.players || []).map(cleanPlayer).slice(0, count),
        subs: (teamObj.subs || []).map(cleanPlayer).slice(0, MAX_SUBS),
      };
    };

    const payload = {
      date: matchDetails.Date,
      location: matchDetails.Location,
      time: matchDetails.Time,
      matchResult: matchDetails.MatchResult ?? "",
      matchType,
      teamA: sanitizeTeam(lineupData.teamA),
      teamB: sanitizeTeam(lineupData.teamB),
    };

    try {
      setMessage("💾 Saving lineup to GitHub...");
      const lineups = await readFromGitHub(FILES.lineups);
      const arr = Array.isArray(lineups) ? lineups : [];
      const idx = arr.findIndex(
        (l) => l.date === payload.date && l.location === payload.location && l.time === payload.time
      );
      if (idx === -1) arr.push(payload);
      else arr[idx] = payload;

      await writeToGitHub(FILES.lineups, arr, `Update lineup for ${payload.date}`);
      setAllLineups(arr);

      setMessage("✅ Lineup saved! Syncing player stats...");

      const statRecords = [];
      ["teamA", "teamB"].forEach((teamKey) => {
        const team = lineupData[teamKey];
        const teamLetter = teamKey === "teamA" ? "A" : "B";
        const teamOutcome = deriveOutcome(matchDetails.MatchResult, teamLetter);
        [...(team?.players || []), ...(team?.subs || [])].forEach((p) => {
          if (!p?.Contributor) return;
          const s = playerStats[p.Contributor] || {};
          statRecords.push(
            formatStat({
              Date: matchDetails.Date,
              Contributor: p.Contributor,
              Rating: p.rating ?? 0,
              Location: matchDetails.Location,
              Time: matchDetails.Time,
              MatchResult: matchDetails.MatchResult ?? "",
              WinLoss: teamOutcome,
              Goal: s.Goal ?? p.goal ?? 0,
              Assist: s.Assist ?? p.assist ?? 0,
              LeftFoot: s.LeftFoot ?? p.leftFoot ?? 0,
              RightFoot: s.RightFoot ?? p.rightFoot ?? 0,
              Head: s.Head ?? p.head ?? 0,
              OtherBodyParts: s.OtherBodyParts ?? p.other ?? 0,
              OwnGoal: s.OwnGoal ?? p.ownGoal ?? 0,
              Error: s.Error ?? p.error ?? 0,
              ManOfTheMatch: !!(s.ManOfTheMatch ?? p.manOfTheMatch),
              AssistTo:
                getPartner(p.Contributor) && (s.Assist ?? p.assist ?? 0) > 0
                  ? p.assistToCount ?? (parseInt(s.AssistTo) || 0)
                  : 0,
              source: "Tactical Dashboard",
            })
          );
        });
      });

      const stats = await readFromGitHub(FILES.stats);
      const statsArr = Array.isArray(stats) ? stats : [];
      const remaining = statsArr.filter(
        (d) =>
          !statRecords.some(
            (f) =>
              (d.Date || "").trim() === (f.Date || "").trim() &&
              (d.Contributor || "").trim().toLowerCase() === (f.Contributor || "").trim().toLowerCase() &&
              (d.Location || "").trim() === (f.Location || "").trim() &&
              (d.Time || "").trim() === (f.Time || "").trim()
          )
      );
      remaining.push(...statRecords);
      await writeToGitHub(FILES.stats, remaining, `Batch upsert stats for ${statRecords.length} players`);

      setMessage("✅ Lineup + player stats saved AND synced to GitHub!");
      setPlayerStats({});
    } catch (err) {
      setMessage(`❌ Save failed: ${err.message}`);
      setTimeout(() => setMessage(""), 6000);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSlot = () => {
    if (lineupMode === "actual") {
      const bodyTotal =
        (slotStats?.LeftFoot || 0) +
        (slotStats?.RightFoot || 0) +
        (slotStats?.Head || 0) +
        (slotStats?.OtherBodyParts || 0);
      const totalGoals = slotStats?.Goal || 0;
      if (totalGoals !== bodyTotal) {
        setMessage(
          `⚠️ Cannot save! Goal (${totalGoals}) ≠ breakdown (${bodyTotal}). Please fix LF + RF + Head + Other.`
        );
        setTimeout(() => setMessage(""), 5000);
        return;
      }
    }

    const { team, idx, player } = slotToEdit;
    let targetTeam = team;
    let targetIdx = idx;
    let forcedMove = false;

    if (player && player.Contributor?.trim().toLowerCase() === "ryan" && team === "B") {
      targetTeam = "A";
      forcedMove = true;
      if (typeof idx === "string" && idx.startsWith("sub")) {
        const teamASubs = lineupData.teamA?.subs || Array(MAX_SUBS).fill(null);
        const emptyIdx = teamASubs.findIndex((p) => p === null);
        targetIdx = emptyIdx !== -1 ? `sub${emptyIdx}` : idx;
      } else {
        const teamAPlayers = lineupData.teamA?.players || Array(11).fill(null);
        const emptyIdx = teamAPlayers.findIndex((p) => p === null);
        targetIdx = emptyIdx !== -1 ? emptyIdx : idx;
      }
    }

    const teamKey = targetTeam === "A" ? "teamA" : "teamB";
    const labels = getFormationLabels(lineupData?.[teamKey]);
    const isSub = typeof targetIdx === "string" && targetIdx.startsWith("sub");
    const slotPosition = isSub ? "SUB" : labels[targetIdx] || "";

    const partner = player ? getPartner(player.Contributor) : null;
    const assistToCount = partner ? parseInt(slotStats?.AssistTo) || 0 : 0;

    const mergedPlayer = player
      ? lineupMode === "predicted"
        ? {
            Contributor: player.Contributor,
            picture: player.picture,
            position: slotPosition,
            slotIndex: isSub ? parseInt(targetIdx.replace("sub", "")) : targetIdx,
          }
        : {
            Contributor: player.Contributor,
            picture: player.picture,
            rating: player.rating,
            goal: slotStats?.Goal ?? 0,
            assist: slotStats?.Assist ?? 0,
            leftFoot: slotStats?.LeftFoot ?? 0,
            rightFoot: slotStats?.RightFoot ?? 0,
            head: slotStats?.Head ?? 0,
            other: slotStats?.OtherBodyParts ?? 0,
            ownGoal: slotStats?.OwnGoal ?? 0,
            error: slotStats?.Error ?? 0,
            manOfTheMatch: !!slotStats?.ManOfTheMatch,
            assistTo: partner && assistToCount > 0 ? partner : "",
            assistToCount,
          }
      : null;

    setLineupData((prev) => {
      const newLineup = JSON.parse(JSON.stringify(prev));
      if (isSub) {
        const subIdx = parseInt(targetIdx.replace("sub", ""));
        if (!Array.isArray(newLineup[teamKey].subs) || newLineup[teamKey].subs.length < MAX_SUBS) {
          const old = Array.isArray(newLineup[teamKey].subs) ? newLineup[teamKey].subs : [];
          newLineup[teamKey].subs = [...old, ...Array(MAX_SUBS - old.length).fill(null)].slice(0, MAX_SUBS);
        }
        newLineup[teamKey].subs[subIdx] = mergedPlayer;
      } else {
        const count = getPlayersCount(newLineup[teamKey]?.formation);
        if (!Array.isArray(newLineup[teamKey].players)) newLineup[teamKey].players = Array(count).fill(null);
        newLineup[teamKey].players[targetIdx] = mergedPlayer;
      }
      return newLineup;
    });

    if (forcedMove) {
      setMessage("💡 Ryan is always on Team A. Moved automatically!");
      setTimeout(() => setMessage(""), 3000);
    }

    if (lineupMode === "actual" && player && slotStats) {
      setPlayerStats((prev) => ({
        ...prev,
        [player.Contributor]: slotStats,
      }));
    }

    setSlotToEdit(null);
    setAddPlayerMode("name");
    setPlayerSearchText("");
    setPlayerFilterGroup("All");
  };

  const renderDetailsCard = () => (
    <div className="td-details-card">
      <h3>Match Details</h3>

      {/* ── Mode Toggle: Actual vs Predicted ── */}
      <div style={{ display: "flex", gap: "8px", marginBottom: "14px", flexWrap: "wrap" }}>
        <button
          type="button"
          onClick={() => setLineupMode("actual")}
          style={{
            flex: 1, minWidth: "140px", padding: "10px 14px", borderRadius: "8px",
            border: lineupMode === "actual" ? "2px solid #2563eb" : "1px solid #cbd5e1",
            background: lineupMode === "actual" ? "#eff6ff" : "#f8fafc",
            color: lineupMode === "actual" ? "#1d4ed8" : "#475569",
            fontWeight: 700, cursor: "pointer",
          }}
        >
          ⚽ Actual Lineup
        </button>
        <button
          type="button"
          onClick={() => setLineupMode("predicted")}
          style={{
            flex: 1, minWidth: "140px", padding: "10px 14px", borderRadius: "8px",
            border: lineupMode === "predicted" ? "2px solid #7c3aed" : "1px solid #cbd5e1",
            background: lineupMode === "predicted" ? "#f5f3ff" : "#f8fafc",
            color: lineupMode === "predicted" ? "#6d28d9" : "#475569",
            fontWeight: 700, cursor: "pointer",
          }}
        >
          🔮 Predicted Lineup
        </button>
      </div>

      <div className="td-inputs">
        <CalendarPicker
          value={matchDetails.Date}
          onChange={(val) => setMatchDetails((d) => ({ ...d, Date: val }))}
        />
        <div className="td-field">
          <label>📍 Location</label>
          <input
            type="text"
            name="Location"
            value={matchDetails.Location}
            onChange={handleChange}
            placeholder="e.g. 傑志"
            list="location-history-list"
          />
          <datalist id="location-history-list">
            {(history.locations || []).map((loc, idx) => (
              <option key={idx} value={loc} />
            ))}
          </datalist>
        </div>
        <div className="td-field">
          <label>🕒 Time</label>
          <input
            type="text"
            name="Time"
            value={matchDetails.Time}
            onChange={handleChange}
            placeholder="e.g. 10:30 AM"
            list="time-history-list"
          />
          <datalist id="time-history-list">
            {(history.times || []).map((time, idx) => (
              <option key={idx} value={time} />
            ))}
          </datalist>
        </div>
        
      </div>
    </div>
  );

  return (
    <div className="td-wrap">
      <h2 className="td-title">⚔️ Tactical Dashboard</h2>

      {message && (
        <div className={`td-toast ${message.includes("✅") ? "success" : "warning"}`}>{message}</div>
      )}

      <div className="td-pitch-container">
        {renderDetailsCard()}

        {lineupData && matchDetails.Date.trim() ? (
          <>
            <div className="td-remark">
              💡 <strong>Tactical Rule:</strong> Ryan is always assigned to{" "}
              <strong>Team A (Left Side)</strong>.
              {lineupMode === "predicted" && (
                <span>
                  {" "}
                  Mode: <strong>Predicted Lineup</strong> (saves pitch positions &amp; win % to{" "}
                  <code>predicted_lineups.json</code>).
                </span>
              )}
            </div>

            <div style={{ display: "flex", gap: "10px", marginBottom: "12px", alignItems: "center", flexWrap: "wrap" }}>
              <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", textTransform: "uppercase", letterSpacing: "0.05em", whiteSpace: "nowrap" }}>
                Match Type:
              </label>
              <select
                value={matchType}
                onChange={(e) => handleMatchTypeChange(e.target.value)}
                style={{
                  padding: "8px 14px", borderRadius: "8px", border: "2px solid #cbd5e1",
                  fontSize: "14px", fontWeight: 600, fontFamily: "'Barlow', sans-serif",
                  color: "#1e3a8a", background: "#f8fafc", cursor: "pointer",
                  minHeight: "40px", minWidth: "180px",
                }}
              >
                <option value="11v11">⚽ 11v11 (4-4-2 etc.)</option>
                <option value="7v7">⚽ 7v7 (3-2-1)</option>
              </select>
            </div>

            {/* Live Winning Percentage Preview */}
            <MatchWinOdds
  teamA={lineupData.teamA}
  teamB={lineupData.teamB}
  availablePlayers={availablePlayers}
  matchStatsData={matchStatsData}
  location={matchDetails.Location}
  matchResult={lineupMode === "actual" ? matchDetails.MatchResult : ""}
  allowOneLessToggle={lineupMode === "actual"}
  oneLessTeam={lineupMode === "actual" ? lineupData.oneLessTeam || "" : ""}
  onOneLessTeamChange={(team) =>
    setLineupData((prev) => (prev ? { ...prev, oneLessTeam: team } : prev))
  }
/>

            <MatchLineup
              key={`${lineupMode}-${matchDetails.Date}-${matchDetails.Location}-${matchDetails.Time}-${matchType}`}
              matchData={matchDetails}
              initialLineup={lineupData}
              layout={layout}
              editMode={true}
              availablePlayers={availablePlayers}
              pictureMap={pictureMap}
              formationOptions={matchType === "7v7" ? ["3-2-1"] : ["4-4-2", "4-3-3", "3-5-2", "4-2-3-1"]}
              onLineupChange={(newLineup) => {
                setLineupData((prev) => ({ ...prev, ...newLineup }));
              }}
              onSlotClick={(team, idx, player) => {
                setSlotToEdit({ team, idx, player });
                setAddPlayerMode("name");
                setPlayerSearchText("");
                setPlayerFilterGroup("All");
                if (player) {
                  const saved = playerStats[player.Contributor] || {};
                  setSlotStats({
                    Goal: saved.Goal ?? player.goal ?? 0,
                    Assist: saved.Assist ?? player.assist ?? 0,
                    LeftFoot: saved.LeftFoot ?? player.leftFoot ?? 0,
                    RightFoot: saved.RightFoot ?? player.rightFoot ?? 0,
                    Head: saved.Head ?? player.head ?? 0,
                    OtherBodyParts: saved.OtherBodyParts ?? player.other ?? 0,
                    Error: saved.Error ?? player.error ?? 0,
                    ManOfTheMatch: saved.ManOfTheMatch ?? player.manOfTheMatch ?? false,
                    AssistTo: saved.AssistTo ?? player.assistToCount ?? 0,
                    OwnGoal: saved.OwnGoal ?? player.ownGoal ?? 0,
                  });
                } else {
                  setSlotStats(null);
                }
              }}
            />

            <div className="td-actions">
              <button className="td-save-btn" onClick={handleSaveLineup} disabled={saving}>
                {saving
                  ? "Saving..."
                  : lineupMode === "predicted"
                  ? "🔮 Save Predicted Lineup"
                  : "💾 Save Tactical Lineup"}
              </button>
            </div>
          </>
        ) : (
          <div className="td-placeholder">
            <p>
              ⚽ Please enter a <strong>Match Date</strong> to load the tactical pitch.
            </p>
          </div>
        )}
      </div>

      {slotToEdit && (
        <div className="td-slot-overlay" onClick={() => setSlotToEdit(null)}>
          <div className="td-slot-modal" onClick={(e) => e.stopPropagation()}>
            <div className="td-slot-header">
              <h3>{slotToEdit.player ? "Edit Player" : "Add Player"}</h3>
              <button
                className="td-slot-close"
                onClick={() => {
                  setSlotToEdit(null);
                  setAddPlayerMode("name");
                  setPlayerSearchText("");
                  setPlayerFilterGroup("All");
                }}
              >
                ✕
              </button>
            </div>

            <div className="td-picker-tabs">
              <button
                className={`td-picker-tab ${addPlayerMode === "name" ? "active" : ""}`}
                onClick={() => setAddPlayerMode("name")}
              >
                📋 By Name
              </button>
              <button
                className={`td-picker-tab ${addPlayerMode === "photo" ? "active" : ""}`}
                onClick={() => setAddPlayerMode("photo")}
              >
                🖼️ By Photo
              </button>
            </div>

            <div className="td-picker-filters">
              <button
                className={`td-filter-pill ${playerFilterGroup === "All" ? "active" : ""}`}
                onClick={() => setPlayerFilterGroup("All")}
              >
                All
              </button>
              {filterGroups.map((group) => (
                <button
                  key={group}
                  className={`td-filter-pill ${playerFilterGroup === group ? "active" : ""}`}
                  onClick={() => setPlayerFilterGroup(group)}
                >
                  {group}
                </button>
              ))}
            </div>

            <div className="td-picker-search">
              <input
                type="text"
                placeholder="🔍 Search player name..."
                value={playerSearchText}
                onChange={(e) => setPlayerSearchText(e.target.value)}
              />
              {playerSearchText && (
                <button className="td-search-clear" onClick={() => setPlayerSearchText("")}>
                  ✕
                </button>
              )}
            </div>

            {addPlayerMode === "name" ? (
              <div className="td-modal-field">
                <label>Select Player:</label>
                <select
                  value={slotToEdit.player?.Contributor || ""}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) {
                      handleSelectPlayer(null);
                    } else {
                      const selected =
                        filteredAvailablePlayers.find((p) => p.Contributor === val) ||
                        availablePlayers.find((p) => p.Contributor === val);
                      if (selected) handleSelectPlayer(selected);
                    }
                  }}
                >
                  <option value="">-- Empty Slot --</option>
                  {filteredAvailablePlayers.map((p) => (
                    <option key={p.Contributor} value={p.Contributor}>
                      {p.Contributor}
                      {p.filterGroup ? ` (${p.filterGroup})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="td-photo-picker">
                {slotToEdit.player && (
                  <button className="td-photo-clear-btn" onClick={() => handleSelectPlayer(null)}>
                    ✕ Clear Selection ({slotToEdit.player.Contributor})
                  </button>
                )}

                <div className="td-photo-grid">
                  {filteredAvailablePlayers.map((p) => {
                    const imgUrl = getPicture(p.Contributor);
                    const isSelected = slotToEdit.player?.Contributor === p.Contributor;
                    return (
                      <div
                        key={p.Contributor}
                        className={`td-photo-card ${isSelected ? "selected" : ""}`}
                        onClick={() => handleSelectPlayer(p)}
                      >
                        {imgUrl ? (
                          <img src={imgUrl} alt={p.Contributor} className="td-photo-avatar" />
                        ) : (
                          <div className="td-photo-avatar td-photo-fallback">
                            {(p.Contributor || "?").charAt(0).toUpperCase()}
                          </div>
                        )}
                        <span className="td-photo-name">{p.Contributor}</span>
                        {isSelected && <span className="td-photo-check">✓</span>}
                      </div>
                    );
                  })}

                  {filteredAvailablePlayers.length === 0 && (
                    <div className="td-photo-empty-msg">No players match your filter.</div>
                  )}
                </div>
              </div>
            )}

            {slotToEdit.player && (
              <div className="td-modal-field">
                <label>Profile Picture</label>
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  {getPicture(slotToEdit.player.Contributor) ? (
                    <img
                      src={getPicture(slotToEdit.player.Contributor)}
                      alt="Current"
                      style={{ width: "48px", height: "48px", borderRadius: "50%", objectFit: "cover", border: "2px solid #cbd5e1" }}
                    />
                  ) : (
                    <div
                      style={{
                        width: "48px", height: "48px", borderRadius: "50%", background: "#e2e8f0",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: "20px", fontWeight: 700, color: "#64748b", border: "2px solid #cbd5e1",
                      }}
                    >
                      {(slotToEdit.player.Contributor || "?").charAt(0).toUpperCase()}
                    </div>
                  )}
                  <span style={{ fontSize: "13px", color: "#64748b" }}>Managed in Match Report editor</span>
                </div>
              </div>
            )}

            {lineupMode === "actual" && slotToEdit.player && (
              <div className="td-modal-field">
                <label>Match Rating (0-10.0):</label>
                <input
                  type="number"
                  min="0"
                  max="10"
                  step="0.1"
                  value={
                    slotToEdit.player.rating !== "" && slotToEdit.player.rating !== undefined
                      ? slotToEdit.player.rating
                      : ""
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    setSlotToEdit((prev) => ({
                      ...prev,
                      player: { ...prev.player, rating: val === "" ? "" : parseFloat(val) },
                    }));
                  }}
                />
              </div>
            )}

            {lineupMode === "actual" && slotToEdit.player && slotStats && (
              <div style={{ borderTop: "2px solid #e2e8f0", marginTop: "16px", paddingTop: "12px" }}>
                <h4 style={{ margin: "0 0 8px", fontFamily: "'Oswald', sans-serif", color: "#1e3a8a", textTransform: "uppercase", fontSize: "13px", letterSpacing: "0.1em" }}>
                  ⚽ Match Stats
                </h4>

                <StatStepper label="Goal" value={slotStats.Goal} onChange={(v) => setSlotStats((s) => ({ ...s, Goal: v }))} />
                <StatStepper label="Assist" value={slotStats.Assist} onChange={(v) => setSlotStats((s) => ({ ...s, Assist: v }))} />

                {getPartner(slotToEdit.player.Contributor) && slotStats.Assist > 0 && (
                  <StatStepper
                    label={`No. of assist to ${getPartner(slotToEdit.player.Contributor)}`}
                    value={slotStats.AssistTo ?? 0}
                    max={slotStats.Assist}
                    onChange={(v) => setSlotStats((s) => ({ ...s, AssistTo: v }))}
                  />
                )}

                <StatStepper label="Left Foot" value={slotStats.LeftFoot} onChange={(v) => setSlotStats((s) => ({ ...s, LeftFoot: v }))} />
                <StatStepper label="Right Foot" value={slotStats.RightFoot} onChange={(v) => setSlotStats((s) => ({ ...s, RightFoot: v }))} />
                <StatStepper label="Head" value={slotStats.Head} onChange={(v) => setSlotStats((s) => ({ ...s, Head: v }))} />
                <StatStepper label="Other Body Parts" value={slotStats.OtherBodyParts} onChange={(v) => setSlotStats((s) => ({ ...s, OtherBodyParts: v }))} />
                <StatStepper label="Own Goal" value={slotStats.OwnGoal} onChange={(v) => setSlotStats((s) => ({ ...s, OwnGoal: v }))} />
                <StatStepper label="Error" value={slotStats.Error} onChange={(v) => setSlotStats((s) => ({ ...s, Error: v }))} />

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0" }}>
                  <span style={{ fontSize: "13px", fontWeight: 600, color: "#475569" }}>Man of the Match</span>
                  <button
                    type="button"
                    onClick={() => setSlotStats((s) => ({ ...s, ManOfTheMatch: !s.ManOfTheMatch }))}
                    style={{
                      padding: "6px 14px", borderRadius: "8px", border: "none", cursor: "pointer",
                      fontWeight: 700, fontFamily: "'Oswald', sans-serif", fontSize: "13px",
                      background: slotStats.ManOfTheMatch ? "#facc15" : "#e2e8f0",
                      color: slotStats.ManOfTheMatch ? "#000" : "#64748b",
                    }}
                  >
                    🏆 {slotStats.ManOfTheMatch ? "MOTM" : "No"}
                  </button>
                </div>
              </div>
            )}

            <div ref={modalActionsRef} className="td-modal-actions">
  {slotToEdit.player && (
    <button
      type="button"
      onClick={handleRemoveSlot}
      style={{
        padding: "10px 14px",
        background: "#fee2e2",
        color: "#b91c1c",
        border: "1px solid #fca5a5",
        borderRadius: "8px",
        cursor: "pointer",
        fontWeight: 700,
        marginRight: "auto",
      }}
    >
      🗑️ Remove Player
    </button>
  )}
  <button
    className="td-modal-cancel"
    onClick={() => {
      setSlotToEdit(null);
      setAddPlayerMode("name");
      setPlayerSearchText("");
      setPlayerFilterGroup("All");
    }}
  >
    Cancel
  </button>
  <button className="td-modal-save" onClick={handleSaveSlot}>
    Save to Pitch
  </button>
</div>
          </div>
        </div>
      )}
    </div>
  );
}

export default TacticalDashboard;