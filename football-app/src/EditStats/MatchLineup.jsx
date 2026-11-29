import React, { useState, useEffect } from "react";
import "./MatchLineup.css";
const GITHUB_OWNER = "ryanhui0410";
const GITHUB_REPO = "football";
const IMAGES_API_URL = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/football-app/public/images`;

// Standardized formations — playersCount controls how many slots render
const FORMATIONS = {
  "4-4-2": {
    playersCount: 11,
    labels: ["GK", "LB", "CB", "CB", "RB", "LM", "CM", "CM", "RM", "ST", "ST"],
    coords: [
      { x: 3, y: 50 }, { x: 16, y: 15 }, { x: 16, y: 38 }, { x: 16, y: 62 }, { x: 16, y: 85 },
      { x: 29.5, y: 15 }, { x: 29.5, y: 38 }, { x: 29.5, y: 62 }, { x: 29.5, y: 85 },
      { x: 43, y: 35 }, { x: 43, y: 65 }
    ]
  },
  "4-3-3": {
    playersCount: 11,
    labels: ["GK", "LB", "CB", "CB", "RB", "CDM", "CM", "CM", "LW", "ST", "RW"],
    coords: [
      { x: 5, y: 50 }, { x: 16, y: 15 }, { x: 16, y: 38 }, { x: 16, y: 62 }, { x: 16, y: 85 },
      { x: 26, y: 50 }, { x: 30, y: 30 }, { x: 30, y: 70 },
      { x: 40, y: 15 }, { x: 43, y: 50 }, { x: 40, y: 85 }
    ]
  },
  "3-5-2": {
    playersCount: 11,
    labels: ["GK", "CB", "CB", "CB", "LWB", "CM", "CM", "CM", "RWB", "ST", "ST"],
    coords: [
      { x: 5, y: 50 }, { x: 16, y: 30 }, { x: 16, y: 50 }, { x: 16, y: 70 },
      { x: 26, y: 10 }, { x: 30, y: 35 }, { x: 30, y: 50 }, { x: 30, y: 65 }, { x: 26, y: 90 },
      { x: 43, y: 35 }, { x: 43, y: 65 }
    ]
  },
  "4-2-3-1": {
    playersCount: 11,
    labels: ["GK", "LB", "CB", "CB", "RB", "CDM", "CDM", "LAM", "CAM", "RAM", "ST"],
    coords: [
      { x: 5, y: 50 }, { x: 16, y: 15 }, { x: 16, y: 38 }, { x: 16, y: 62 }, { x: 16, y: 85 },
      { x: 26, y: 35 }, { x: 26, y: 65 },
      { x: 36, y: 20 }, { x: 36, y: 50 }, { x: 36, y: 80 }, { x: 43, y: 50 }
    ]
  },
  // ✅ NEW: 7v7 formation (3-2-1)
  "3-2-1": {
    playersCount: 7,
    labels: ["GK", "LB", "CB", "RB", "LM", "RM", "ST"],
    coords: [
      { x: 5, y: 50 },
      { x: 17, y: 20 }, { x: 17, y: 50 }, { x: 17, y: 80 },
      { x: 31, y: 30 }, { x: 31, y: 70 },
      { x: 43, y: 50 }
    ]
  },
};

const MAX_SUBS = 4;
const DEFAULT_FORMATIONS = ["4-4-2", "4-3-3", "3-5-2", "4-2-3-1"];

function getPlayersCount(formation) {
  return FORMATIONS[formation]?.playersCount ?? 11;
}

function makePlayersArray(formation) {
  return Array(getPlayersCount(formation)).fill(null);
}

function migrateLineupData(oldLineup) {
  if (!oldLineup) return { formation: "4-4-2", players: Array(11).fill(null), subs: Array(MAX_SUBS).fill(null) };

  const formation = oldLineup.formation || "4-4-2";
  const count = getPlayersCount(formation);

  if (Array.isArray(oldLineup.players)) {
    const players = [...oldLineup.players];
    while (players.length < count) players.push(null);
    const subs = Array.isArray(oldLineup.subs) ? [...oldLineup.subs] : [];
    while (subs.length < MAX_SUBS) subs.push(null);
    return { formation, players: players.slice(0, count), subs };
  }

  const players = Array(count).fill(null);
  const mapping = { "GK0": 0, "DEF0": 1, "DEF1": 2, "DEF2": 3, "DEF3": 4, "MID0": 5, "MID1": 6, "MID2": 7, "MID3": 8, "MID4": 6, "FWD0": 9, "FWD1": 10, "FWD2": 9, "AM0": 6 };
  Object.entries(oldLineup.players || {}).forEach(([key, player]) => {
    const idx = mapping[key] !== undefined ? mapping[key] : 0;
    if (idx < count && player && player.Contributor) players[idx] = player;
  });

  return { formation, players, subs: Array(MAX_SUBS).fill(null) };
}

function MatchLineup({
  matchData,
  initialLineup,
  layout = "horizontal",
  getRatingColor,
  getPlayerMatchStats,
  editMode = false,
  onLineupChange,
  onSlotClick,
  pictureMap: pictureMapProp,
  formationOptions = DEFAULT_FORMATIONS,
}) {
  const isVertical = layout === "vertical";

  const [teamAFormation, setTeamAFormation] = useState("4-4-2");
  const [teamBFormation, setTeamBFormation] = useState("4-4-2");
  const [teamAPlayers, setTeamAPlayers] = useState(Array(11).fill(null));
  const [teamBPlayers, setTeamBPlayers] = useState(Array(11).fill(null));
  const [teamASubs, setTeamASubs] = useState(Array(MAX_SUBS).fill(null));
  const [teamBSubs, setTeamBSubs] = useState(Array(MAX_SUBS).fill(null));
  const [ownPictureMap, setOwnPictureMap] = useState({});

  useEffect(() => {
    if (pictureMapProp && Object.keys(pictureMapProp).length > 0) return;
    let cancelled = false;
    fetch(`${IMAGES_API_URL}?t=${Date.now()}`)
      .then(res => res.ok ? res.json() : [])
      .then(files => {
        if (cancelled || !Array.isArray(files)) return;
        const map = {};
        files
          .filter(f => /\.(jpe?g|png)$/i.test(f.name))
          .forEach(f => {
            map[f.name.replace(/\.(jpe?g|png)$/i, "").toLowerCase()] = f.download_url;
          });
        setOwnPictureMap(map);
      })
      .catch(err => console.error("Failed to fetch GitHub images:", err));
    return () => { cancelled = true; };
  }, [pictureMapProp]);

  const pictureMap = pictureMapProp && Object.keys(pictureMapProp).length > 0
    ? pictureMapProp
    : ownPictureMap;

  useEffect(() => {
    if (initialLineup) {
      const migratedA = migrateLineupData(initialLineup.teamA);
      const migratedB = migrateLineupData(initialLineup.teamB);

      setTeamAFormation(migratedA.formation);
      setTeamBFormation(migratedB.formation);
      setTeamAPlayers(migratedA.players);
      setTeamBPlayers(migratedB.players);
      setTeamASubs(migratedA.subs || Array(MAX_SUBS).fill(null));
      setTeamBSubs(migratedB.subs || Array(MAX_SUBS).fill(null));
    }
  }, [initialLineup]);

  const calcTeamAvg = (players, subs) => {
    const all = [...(players || []), ...(subs || [])];
    const ratings = all
      .filter(p => p && p.rating != null && !isNaN(parseFloat(p.rating)))
      .map(p => parseFloat(p.rating));
    if (ratings.length === 0) return null;
    return (ratings.reduce((s, r) => s + r, 0) / ratings.length).toFixed(1);
  };

  const avgA = calcTeamAvg(teamAPlayers, teamASubs);
  const avgB = calcTeamAvg(teamBPlayers, teamBSubs);

  const getAvgColor = (avg) => {
    if (getRatingColor) return getRatingColor(avg);
    const r = parseFloat(avg);
    if (isNaN(r)) return '#9e9e9e';
    if (r >= 9.0) return '#2563eb';
    if (r >= 7.0) return '#16a34a';
    if (r >= 5.0) return '#ea580c';
    return '#dc2626';
  };

  const resolveStats = (player) => ({
    goals: parseInt(player.goals ?? player.goal) || 0,
    assists: parseInt(player.assists ?? player.assist) || 0,
    isMotm: player.isMotm === true || player.manOfTheMatch === true,
    errors: parseInt(player.errors ?? player.error) || 0,
    ownGoals: parseInt(player.ownGoals ?? player.ownGoal) || 0,
  });

  const isGoalMismatch = (player) => {
    const totalGoals = parseInt(player.goals ?? player.goal) || 0;
    const bodyTotal =
      (parseInt(player.leftFoot) || 0) +
      (parseInt(player.rightFoot) || 0) +
      (parseInt(player.head) || 0) +
      (parseInt(player.other ?? player.otherBodyParts) || 0);
    return totalGoals !== bodyTotal;
  };

  const resolvePicture = (player) =>
    pictureMap?.[player.Contributor?.toLowerCase()]
    || player.picture
    || "";

  const getSlotPosition = (pos, team) => {
    if (!isVertical) {
      return {
        left: `${team === "A" ? pos.x : 100 - pos.x}%`,
        top: `${team === "A" ? pos.y : 100 - pos.y}%`
      };
    } else {
      return {
        left: `${team === "A" ? pos.y : 100 - pos.y}%`,
        top: `${team === "A" ? 100 - pos.x : pos.x}%`
      };
    }
  };

  const handleSlotClick = (team, idx, currentPlayer) => {
    if (editMode && onSlotClick) {
      onSlotClick(team, idx, currentPlayer);
    }
  };

  const renderRightStrip = (stats, keyPrefix) => {
    const { goals, errors, ownGoals } = stats;
    if (goals === 0 && errors === 0 && ownGoals === 0) return null;
    return (
      <div className="stat-badge stat-strip-right">
        {[...Array(goals)].map((_, i) => (
          <span key={`${keyPrefix}-goal-${i}`} className="icon">⚽</span>
        ))}
        {[...Array(errors)].map((_, i) => (
          <span key={`${keyPrefix}-error-${i}`} className="icon icon-error">E</span>
        ))}
        {[...Array(ownGoals)].map((_, i) => (
          <span key={`${keyPrefix}-og-${i}`} className="icon icon-og">OG</span>
        ))}
      </div>
    );
  };

  const renderPlayerCard = (player, keyPrefix) => {
    const stats = resolveStats(player);
    const { assists, isMotm } = stats;
    const pic = resolvePicture(player);
    const mismatch = isGoalMismatch(player);

    return (
      <div
        className={`slot-card ${isMotm ? 'motm' : ''} ${mismatch ? 'goal-mismatch' : ''}`}
        style={mismatch ? { boxShadow: '0 0 0 2px #ef4444, 0 0 8px rgba(239,68,68,0.4)' } : undefined}
      >
        {isMotm && <div className="motm-badge">MOTM</div>}

        {mismatch && (
          <div
            className="mismatch-badge"
            style={{
              position: 'absolute', top: '-4px', right: '-4px',
              background: '#ef4444', color: '#fff', borderRadius: '50%',
              width: '18px', height: '18px', display: 'flex',
              alignItems: 'center', justifyContent: 'center',
              fontSize: '11px', fontWeight: 800, zIndex: 10,
              boxShadow: '0 1px 4px rgba(0,0,0,0.3)',
            }}
            title={`Goal mismatch: ${parseInt(player.goals ?? player.goal) || 0} goals ≠ breakdown`}
          >⚠</div>
        )}

                <div
          className="card-rating-badge"
          style={{
            backgroundColor: isMotm
              ? '#2563eb'
              : (getRatingColor ? getRatingColor(player.rating) : '#9e9e9e'),
            ...(isMotm ? {
              top: '50%',
              right: '-18px',
              transform: 'translateY(-35%)',
              border: '2px solid #fff',
              boxShadow: '0 0 8px rgba(37,99,235,0.6)',
            } : undefined),
            ...(mismatch ? { border: '2px solid #ef4444' } : undefined),
          }}
        >
          {isMotm && <span style={{ fontSize: '10px', marginRight: '2px' }}>⭐</span>}
          {player.rating != null ? parseFloat(player.rating).toFixed(1) : '—'}
        </div>

        <div className="player-icon-wrapper">
          <img
            src={pic}
            alt={player.Contributor}
            style={{ visibility: pic ? "visible" : "hidden" }}
          />
          {assists > 0 && (
            <div className="stat-badge assists">
              {[...Array(assists)].map((_, i) => (
                <span key={`${keyPrefix}-assist-${i}`} className="icon">👟</span>
              ))}
            </div>
          )}
          {renderRightStrip(stats, keyPrefix)}
        </div>

        <div className="slot-info">
          <span className="slot-name">{player.Contributor}</span>
        </div>
      </div>
    );
  };

  const renderSubSlot = (team, subIdx) => {
    const subsArr = team === "A" ? teamASubs : teamBSubs;
    const player = subsArr[subIdx];

    return (
      <div
        key={`${team}-sub-${subIdx}`}
        className={`sub-slot ${player ? "filled" : "empty"} ${editMode ? 'editable' : ''}`}
        onClick={() => handleSlotClick(team, `sub${subIdx}`, player)}
      >
        {player ? (
          renderPlayerCard(player, `sub-${subIdx}`)
        ) : (
          <div className="empty-sub-card">
            <span className="empty-sub-label">SUB {subIdx + 1}</span>
          </div>
        )}
      </div>
    );
  };

  // ✅ Renders only playersCount slots based on formation
  const renderSlots = (formation, team, playersArr) => {
    const formationDef = FORMATIONS[formation] || FORMATIONS["4-4-2"];
    const count = formationDef.playersCount;

    return formationDef.coords.slice(0, count).map((pos, idx) => {
      const player = playersArr[idx];
      const label = formationDef.labels[idx];
      const slotStyle = getSlotPosition(pos, team);

      return (
        <div
          key={`${team}-${idx}`}
          className={`pitch-slot ${player ? "filled" : "empty"} ${editMode ? 'editable' : ''}`}
          style={slotStyle}
          onClick={() => handleSlotClick(team, idx, player)}
        >
          {player ? (
            renderPlayerCard(player, `pitch-${team}-${idx}`)
          ) : (
            <div className="empty-slot-card">
              <div className="empty-slot-icon">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                  <circle cx="12" cy="7" r="4"></circle>
                </svg>
              </div>
              <span className="empty-slot-label">{label}</span>
              {editMode && <span className="empty-slot-hint">Click to add</span>}
            </div>
          )}
        </div>
      );
    });
  };

  // ✅ Resize player array when formation changes
  const handleFormationChange = (team, newFormation) => {
    const newCount = getPlayersCount(newFormation);

    if (team === "A") {
      const resized = [...teamAPlayers];
      while (resized.length < newCount) resized.push(null);
      setTeamAFormation(newFormation);
      setTeamAPlayers(resized.slice(0, newCount));
      onLineupChange && onLineupChange({
        teamA: { formation: newFormation, players: resized.slice(0, newCount), subs: teamASubs },
        teamB: { formation: teamBFormation, players: teamBPlayers, subs: teamBSubs }
      });
    } else {
      const resized = [...teamBPlayers];
      while (resized.length < newCount) resized.push(null);
      setTeamBFormation(newFormation);
      setTeamBPlayers(resized.slice(0, newCount));
      onLineupChange && onLineupChange({
        teamA: { formation: teamAFormation, players: teamAPlayers, subs: teamASubs },
        teamB: { formation: newFormation, players: resized.slice(0, newCount), subs: teamBSubs }
      });
    }
  };

  return (
    <div className={`match-lineup-container ${isVertical ? "layout-vertical" : "layout-horizontal"}`}>
      <div className="lineup-content">
        <div className="pitch-and-controls">

          {/* ✅ Formation selectors (edit mode only) */}
          {editMode && (
            <div className="formation-selectors">
              <div className="formation-selector">
                <label>Team A Formation:</label>
                <select
                  value={teamAFormation}
                  onChange={(e) => handleFormationChange("A", e.target.value)}
                >
                  {formationOptions.map(f => (
                    <option key={f} value={f}>{f} ({getPlayersCount(f)}v{getPlayersCount(f)})</option>
                  ))}
                </select>
              </div>
              <div className="formation-selector">
                <label>Team B Formation:</label>
                <select
                  value={teamBFormation}
                  onChange={(e) => handleFormationChange("B", e.target.value)}
                >
                  {formationOptions.map(f => (
                    <option key={f} value={f}>{f} ({getPlayersCount(f)}v{getPlayersCount(f)})</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* THE PITCH */}
          <div className={`pitch-wrapper ${isVertical ? "vertical" : ""}`}>
            <div className="team-label team-b-label">
              Team B
              {avgB && <span className="team-avg" style={{ color: getAvgColor(avgB) }}>{avgB}</span>}
            </div>
            <div className="team-label team-a-label">
              Team A
              {avgA && <span className="team-avg" style={{ color: getAvgColor(avgA) }}>{avgA}</span>}
            </div>

            <div className="pitch-lines">
              <div className="pitch-outline" />
              <div className="center-line" />
              <div className="center-circle" />
              <div className="penalty-box-left" />
              <div className="penalty-box-right" />
            </div>

            {renderSlots(teamAFormation, "A", teamAPlayers)}
            {renderSlots(teamBFormation, "B", teamBPlayers)}
          </div>

          {/* === SUBSTITUTES BENCH === */}
          <div className="subs-container">
            <div className="subs-team">
              <h4 className="subs-label">Team A Subs</h4>
              <div className="subs-row">
                {teamASubs.map((_, i) => renderSubSlot("A", i))}
              </div>
            </div>
            <div className="subs-team">
              <h4 className="subs-label">Team B Subs</h4>
              <div className="subs-row">
                {teamBSubs.map((_, i) => renderSubSlot("B", i))}
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}

export default MatchLineup;