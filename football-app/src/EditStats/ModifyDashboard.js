import React, { useState, useEffect, useMemo } from "react";
import { App as CapacitorApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import MatchStatsModal from "./MatchStatsModal";
import "./ModifyDashboard.css";
import { readFromGitHub, writeToGitHub, uploadImageToGitHub, FILES } from "../githubAPI";
import FilterBar from "./FilterBar";
import ContributorMatchList from "./ContributorMatchList";
import MatchChoiceModal from "./MatchChoiceModal";
import MatchReportModal from "./MatchReportModal";
import {
  HOME_FILTER_GROUPS,
  buildAllContributors,
  buildResolvedMatch,
  buildStatRecordsForSave,
  clonePredictedToActualLineup,
  findLineupMatch,
  getMatchResultFromStats,
  getPartner,
  normalizeDate,
  normalizeMatchResult,
  normalizeName,
  sanitizeTeamForSave,
} from "./modifyHelpers";

const GITHUB_OWNER = "ryanhui0410";
const GITHUB_REPO = "football";
const IMAGES_API_URL = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/football-app/public/images`;

function getLayoutType() {
  const isMobileWidth = window.innerWidth <= 850;
  const isPortrait = window.innerHeight > window.innerWidth;
  return isMobileWidth && isPortrait ? "vertical" : "horizontal";
}

function ModifyDashboard({ contributors, onSave }) {
  const [statsModalOpen, setStatsModalOpen] = useState(false);
  const [selectedStats, setSelectedStats] = useState(null);
  const [choiceMatch, setChoiceMatch] = useState(null);
  const [matchReport, setMatchReport] = useState(null);
  const [matchStatsData, setMatchStatsData] = useState([]);
  const [allLineups, setAllLineups] = useState([]);
  const [isEditingReport, setIsEditingReport] = useState(false);
  const [availablePlayers, setAvailablePlayers] = useState([]);
  const [slotToEdit, setSlotToEdit] = useState(null);
  const [editedLineup, setEditedLineup] = useState(null);
  const [lineupVersion, setLineupVersion] = useState(0);
  const [reportPerspective, setReportPerspective] = useState("");
  const [editedResult, setEditedResult] = useState("");
  const [slotStats, setSlotStats] = useState(null);
  const [selectedGroupPlayer, setSelectedGroupPlayer] = useState(null);
  const [pictureMap, setPictureMap] = useState({});
  const [activeFilter, setActiveFilter] = useState("All");
  const [expandedGroup, setExpandedGroup] = useState(null);
  const [layout, setLayout] = useState(getLayoutType());
  const [allPredictedLineups, setAllPredictedLineups] = useState([]);
  const [predictedReport, setPredictedReport] = useState(null);
  const [lineupViewMode, setLineupViewMode] = useState("actual");

  // ═══════════════ BACK GESTURE (Capacitor + Browser) ═══════════════
  useEffect(() => {
    const closeTopModal = () => {
      if (slotToEdit) {
        setSlotToEdit(null);
        setSlotStats(null);
      } else if (matchReport || predictedReport) {
        setMatchReport(null);
        setPredictedReport(null);
        setIsEditingReport(false);
        setEditedLineup(null);
      } else if (statsModalOpen) {
        setStatsModalOpen(false);
      } else if (choiceMatch) {
        setChoiceMatch(null);
      } else {
        return false;
      }
      return true;
    };

    let capacitorListener;
    if (Capacitor.isNativePlatform()) {
      capacitorListener = CapacitorApp.addListener("backButton", ({ canGoBack }) => {
        const closed = closeTopModal();
        if (!closed) {
          if (canGoBack) {
            window.history.back();
          } else {
            CapacitorApp.exitApp();
          }
        }
      });
    }

    const handlePopState = () => {
      closeTopModal();
    };
    window.addEventListener("popstate", handlePopState);

    return () => {
      if (capacitorListener) capacitorListener.then((l) => l.remove());
      window.removeEventListener("popstate", handlePopState);
    };
  }, [slotToEdit, matchReport, predictedReport, statsModalOpen, choiceMatch]);

  // ═══════════════ LOAD DATA ═══════════════
  useEffect(() => {
    const loadData = async () => {
      try {
        const [lineups, predictedLineups, stats, players, imageFiles] = await Promise.all([
          readFromGitHub(FILES.lineups),
          readFromGitHub(FILES.predictedLineups).catch(() => []),
          readFromGitHub(FILES.stats),
          readFromGitHub(FILES.playerAttributes),
          fetch(`${IMAGES_API_URL}?t=${Date.now()}`).then((r) => (r.ok ? r.json() : [])),
        ]);
        setAllLineups(Array.isArray(lineups) ? lineups : []);
        setAllPredictedLineups(Array.isArray(predictedLineups) ? predictedLineups : []);
        setMatchStatsData(Array.isArray(stats) ? stats : []);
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
        console.error("Failed to fetch data:", err);
      }
    };
    loadData();
  }, []);

  // ═══════════════ RESPONSIVE LAYOUT ═══════════════
  useEffect(() => {
    const handleResize = () => setLayout(getLayoutType());
    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("orientationchange", handleResize);
    };
  }, []);

  // ═══════════════ DERIVED LISTS & FILTERS ═══════════════
  const allContributors = useMemo(
    () =>
      buildAllContributors({
        contributors,
        allLineups,
        allPredictedLineups,
        matchStatsData,
      }),
    [contributors, allLineups, allPredictedLineups, matchStatsData]
  );

  const filterGroups = useMemo(() => {
    if (!availablePlayers.length) return HOME_FILTER_GROUPS;
    const groups = new Set();
    availablePlayers.forEach((p) => {
      const g = (p.filterGroup || "").trim();
      if (g) groups.add(g);
    });
    const matched = HOME_FILTER_GROUPS.filter((g) => groups.has(g));
    return matched.length > 0 ? matched : HOME_FILTER_GROUPS;
  }, [availablePlayers]);

  const groupPlayerNames = useMemo(() => {
    if (!expandedGroup) return [];
    return availablePlayers
      .filter((p) => (p.filterGroup || "").trim() === expandedGroup)
      .map((p) => p.Contributor)
      .sort((a, b) => (a || "").localeCompare(b || ""));
  }, [availablePlayers, expandedGroup]);

  const displayContributors = useMemo(() => {
    if (activeFilter === "All") return allContributors;
    if (activeFilter === "Ryan")
      return allContributors.filter((c) => normalizeName(c.name) === "ryan");
    if (activeFilter === "Darren")
      return allContributors.filter((c) => normalizeName(c.name) === "darren");

    if (HOME_FILTER_GROUPS.includes(activeFilter)) {
      if (selectedGroupPlayer) {
        return allContributors.filter(
          (c) => normalizeName(c.name) === normalizeName(selectedGroupPlayer)
        );
      }
      const groupSet = new Set(
        availablePlayers
          .filter((p) => (p.filterGroup || "").trim() === activeFilter)
          .map((p) => normalizeName(p.Contributor))
      );
      return allContributors.filter((c) => groupSet.has(normalizeName(c.name)));
    }

    return allContributors;
  }, [allContributors, activeFilter, availablePlayers, selectedGroupPlayer]);

  // ═══════════════ HANDLERS ═══════════════
  const openStatsModal = (match, contributorName) => {
    const resolved = buildResolvedMatch({
      match,
      contributorName,
      allLineups,
      matchStatsData,
      pictureMap,
    });
    setSelectedStats(resolved);
    setStatsModalOpen(true);
  };

  const fetchAndOpenReport = (isEditMode = false) => {
    const actualFound = findLineupMatch(allLineups, choiceMatch.match);
    const predictedFound = findLineupMatch(allPredictedLineups, choiceMatch.match);

    if (!actualFound && !predictedFound) {
      alert("No tactical report found.");
      return;
    }

    setMatchReport(actualFound);
    setPredictedReport(predictedFound);
    setReportPerspective(choiceMatch.name);
    setChoiceMatch(null);

    const seededResult = actualFound
      ? getMatchResultFromStats(actualFound, matchStatsData)
      : "";
    setEditedResult(seededResult);

    if (actualFound) {
      setLineupViewMode("actual");
      setEditedLineup(JSON.parse(JSON.stringify(actualFound)));
      setIsEditingReport(isEditMode);
    } else if (isEditMode) {
      setLineupViewMode("actual");
      setEditedLineup(clonePredictedToActualLineup(predictedFound, null));
      setIsEditingReport(true);
    } else {
      setLineupViewMode("predicted");
      setEditedLineup(null);
      setIsEditingReport(false);
    }

    setLineupVersion((v) => v + 1);
  };

  const handleCopyPredictedToActual = () => {
    if (!predictedReport) return;
    const copied = clonePredictedToActualLineup(predictedReport, matchReport);
    setEditedLineup(copied);
    setEditedResult(
      matchReport ? getMatchResultFromStats(matchReport, matchStatsData) : editedResult || ""
    );
    setLineupViewMode("actual");
    setIsEditingReport(true);
    setLineupVersion((v) => v + 1);
  };

  const handleSaveReportLineup = async () => {
    if (!editedLineup) return;

    const cleanResult = normalizeMatchResult(editedResult);
    const payload = {
  date: editedLineup.date,
  location: editedLineup.location,
  time: editedLineup.time,
  matchResult: cleanResult,
  matchType: editedLineup.matchType || "11v11",
  oneLessTeam:
    editedLineup.oneLessTeam === "A" || editedLineup.oneLessTeam === "B"
      ? editedLineup.oneLessTeam
      : "",
  teamA: sanitizeTeamForSave(editedLineup.teamA),
  teamB: sanitizeTeamForSave(editedLineup.teamB),
};

    try {
      const lineups = await readFromGitHub(FILES.lineups);
      const arr = Array.isArray(lineups) ? lineups : [];
      const idx = arr.findIndex(
        (l) =>
          normalizeDate(l.date) === normalizeDate(payload.date) &&
          (l.location || "").trim().toLowerCase() ===
            (payload.location || "").trim().toLowerCase() &&
          (l.time || "").trim().toLowerCase() === (payload.time || "").trim().toLowerCase()
      );
      if (idx === -1) arr.push(payload);
      else arr[idx] = payload;

      await writeToGitHub(FILES.lineups, arr, `Update lineup for ${payload.date}`);

      const statRecords = buildStatRecordsForSave(payload);
      const stats = await readFromGitHub(FILES.stats);
      const statsArr = Array.isArray(stats) ? stats : [];
      const remaining = statsArr.filter(
        (d) =>
          !statRecords.some(
            (f) =>
              normalizeDate(d.Date) === normalizeDate(f.Date) &&
              normalizeName(d.Contributor) === normalizeName(f.Contributor) &&
              (d.Location || "").trim().toLowerCase() ===
                (f.Location || "").trim().toLowerCase() &&
              (d.Time || "").trim().toLowerCase() === (f.Time || "").trim().toLowerCase()
          )
      );
      remaining.push(...statRecords);
      await writeToGitHub(FILES.stats, remaining, `Update stats for ${payload.date}`);

      alert("✅ Match Report saved and stats synced!");

      const updatedReport = JSON.parse(JSON.stringify(payload));
      setIsEditingReport(false);
      setEditedResult(cleanResult);
      setMatchReport(updatedReport);
      setEditedLineup(updatedReport);
      setMatchStatsData(remaining);
      setLineupVersion((v) => v + 1);
      setAllLineups((prev) => {
        const i = prev.findIndex(
          (l) =>
            normalizeDate(l.date) === normalizeDate(payload.date) &&
            (l.location || "").trim().toLowerCase() ===
              (payload.location || "").trim().toLowerCase() &&
            (l.time || "").trim().toLowerCase() === (payload.time || "").trim().toLowerCase()
        );
        if (i === -1) return [...prev, updatedReport];
        const next = [...prev];
        next[i] = updatedReport;
        return next;
      });
    } catch (err) {
      console.error("Save failed:", err);
      alert(`❌ Failed to save: ${err.message}`);
    }
  };
  const handleSaveOneLessTeam = async (team) => {
  if (!matchReport) return;
  const cleanTeam = team === "A" || team === "B" ? team : "";
  const updated = { ...matchReport, oneLessTeam: cleanTeam };

  setMatchReport(updated);
  setAllLineups((prev) => {
    const i = prev.findIndex(
      (l) =>
        normalizeDate(l.date) === normalizeDate(matchReport.date) &&
        (l.location || "").trim().toLowerCase() ===
          (matchReport.location || "").trim().toLowerCase() &&
        (l.time || "").trim().toLowerCase() ===
          (matchReport.time || "").trim().toLowerCase()
    );
    if (i === -1) return prev;
    const next = [...prev];
    next[i] = updated;
    return next;
  });

  try {
    const lineups = await readFromGitHub(FILES.lineups);
    const arr = Array.isArray(lineups) ? lineups : [];
    const idx = arr.findIndex(
      (l) =>
        normalizeDate(l.date) === normalizeDate(matchReport.date) &&
        (l.location || "").trim().toLowerCase() ===
          (matchReport.location || "").trim().toLowerCase() &&
        (l.time || "").trim().toLowerCase() ===
          (matchReport.time || "").trim().toLowerCase()
    );
    if (idx !== -1) {
      arr[idx] = { ...arr[idx], oneLessTeam: cleanTeam };
      await writeToGitHub(
        FILES.lineups,
        arr,
        `Update 1-player-less (${cleanTeam || "none"}) for ${matchReport.date}`
      );
    }
  } catch (err) {
    console.error("Failed to save 1-player-less:", err);
    alert(`❌ Failed to save 1-player-less: ${err.message}`);
  }
};
  const handleRemoveSlotPlayer = () => {
  if (!slotToEdit) return;
  const { team, idx } = slotToEdit;
  const teamKey = team === "A" ? "teamA" : "teamB";

  setEditedLineup((prev) => {
    if (!prev) return prev;
    const newLineup = JSON.parse(JSON.stringify(prev));
    if (typeof idx === "string" && idx.startsWith("sub")) {
      const subIdx = parseInt(idx.replace("sub", ""), 10);
      if (!Array.isArray(newLineup[teamKey].subs) || newLineup[teamKey].subs.length < 4) {
        const old = Array.isArray(newLineup[teamKey].subs) ? newLineup[teamKey].subs : [];
        newLineup[teamKey].subs = [
          ...old,
          ...Array(Math.max(0, 4 - old.length)).fill(null),
        ].slice(0, 4);
      }
      newLineup[teamKey].subs[subIdx] = null;
    } else {
      const count = newLineup[teamKey]?.formation === "3-2-1" ? 7 : 11;
      if (!Array.isArray(newLineup[teamKey].players)) {
        newLineup[teamKey].players = Array(count).fill(null);
      }
      newLineup[teamKey].players[idx] = null;
    }
    return newLineup;
  });

  setLineupVersion((v) => v + 1);
  setSlotToEdit(null);
  setSlotStats(null);
};
  const handleSaveSlotToPitch = async () => {
    const bodyTotal =
      (slotStats?.leftFoot || 0) +
      (slotStats?.rightFoot || 0) +
      (slotStats?.head || 0) +
      (slotStats?.other || 0);
    const totalGoals = slotStats?.goal || 0;
    if (totalGoals !== bodyTotal) {
      alert(
        `⚠️ Cannot save to pitch!\n\nGoal (${totalGoals}) ≠ LF(${slotStats?.leftFoot || 0}) + RF(${
          slotStats?.rightFoot || 0
        }) + Head(${slotStats?.head || 0}) + Other(${
          slotStats?.other || 0
        }) = ${bodyTotal}\n\nPlease fix the breakdown to match total goals.`
      );
      return;
    }

    const { team, idx, player } = slotToEdit;
    let picture = player?.picture ?? "";

    if (slotStats?.picture && slotStats.picture.startsWith("data:")) {
      try {
        picture = await uploadImageToGitHub(
          slotStats.picture,
          `${player.Contributor}.jpeg`,
          `Upload profile picture: ${player.Contributor}`
        );
        setPictureMap((prev) => ({
          ...prev,
          [normalizeName(player.Contributor)]: picture,
        }));
      } catch (err) {
        alert(`⚠️ Picture upload failed: ${err.message}`);
        return;
      }
    }

    const teamKey = team === "A" ? "teamA" : "teamB";
    const partner = player ? getPartner(player.Contributor) : null;
    const mergedPlayer = player
      ? {
          ...player,
          picture,
          rating: slotStats?.rating ?? player.rating,
          goal: slotStats?.goal ?? 0,
          assist: slotStats?.assist ?? 0,
          error: slotStats?.error ?? 0,
          ownGoal: slotStats?.ownGoal ?? 0,
          leftFoot: slotStats?.leftFoot ?? 0,
          rightFoot: slotStats?.rightFoot ?? 0,
          head: slotStats?.head ?? 0,
          other: slotStats?.other ?? 0,
          manOfTheMatch: slotStats?.manOfTheMatch === true,
          assistTo: partner && (slotStats?.assistToCount ?? 0) > 0 ? partner : "",
          assistToCount: partner ? slotStats?.assistToCount ?? 0 : 0,
        }
      : null;

    setEditedLineup((prev) => {
      const newLineup = JSON.parse(JSON.stringify(prev));
      if (typeof idx === "string" && idx.startsWith("sub")) {
        const subIdx = parseInt(idx.replace("sub", ""));
        if (!Array.isArray(newLineup[teamKey].subs) || newLineup[teamKey].subs.length < 4) {
          const old = Array.isArray(newLineup[teamKey].subs) ? newLineup[teamKey].subs : [];
          newLineup[teamKey].subs = [
            ...old,
            ...Array(Math.max(0, 4 - old.length)).fill(null),
          ].slice(0, 4);
        }
        newLineup[teamKey].subs[subIdx] = mergedPlayer;
      } else {
        if (!Array.isArray(newLineup[teamKey].players)) {
          newLineup[teamKey].players = Array(11).fill(null);
        }
        newLineup[teamKey].players[idx] = mergedPlayer;
      }
      return newLineup;
    });
    setLineupVersion((v) => v + 1);
    setSlotToEdit(null);
  };

  return (
    <div className="md-wrap">
      <FilterBar
        activeFilter={activeFilter}
        expandedGroup={expandedGroup}
        selectedGroupPlayer={selectedGroupPlayer}
        filterGroups={filterGroups}
        groupPlayerNames={groupPlayerNames}
        onSelectAll={() => {
          setActiveFilter("All");
          setExpandedGroup(null);
          setSelectedGroupPlayer(null);
        }}
        onSelectPlayer={(name) => {
          setActiveFilter(name);
          setExpandedGroup(null);
          setSelectedGroupPlayer(null);
        }}
        onToggleGroup={(group) => {
          if (expandedGroup === group) {
            setExpandedGroup(null);
            setActiveFilter("All");
            setSelectedGroupPlayer(null);
          } else {
            setExpandedGroup(group);
            setActiveFilter(group);
            setSelectedGroupPlayer(null);
          }
        }}
        onSelectGroupPlayer={(name) => {
          setSelectedGroupPlayer(name);
          setExpandedGroup(null);
        }}
      />

      {displayContributors.map((contributor) => (
        <ContributorMatchList
          key={contributor.name}
          contributor={contributor}
          onSelectMatch={setChoiceMatch}
        />
      ))}

      <MatchStatsModal
        open={statsModalOpen}
        match={selectedStats}
        onClose={() => setStatsModalOpen(false)}
      />

      {!(matchReport || predictedReport) && (
        <MatchChoiceModal
          choiceMatch={choiceMatch}
          onClose={() => setChoiceMatch(null)}
          onViewStats={() => {
            openStatsModal(choiceMatch.match, choiceMatch.name);
            setChoiceMatch(null);
          }}
          onViewReport={() => fetchAndOpenReport(false)}
          onEditReport={() => fetchAndOpenReport(true)}
        />
      )}

      <MatchReportModal
        matchReport={matchReport}
        predictedReport={predictedReport}
        lineupViewMode={lineupViewMode}
        setLineupViewMode={setLineupViewMode}
        isEditingReport={isEditingReport}
        editedLineup={editedLineup}
        setEditedLineup={setEditedLineup}
        lineupVersion={lineupVersion}
        reportPerspective={reportPerspective}
        editedResult={editedResult}
        setEditedResult={setEditedResult}
        matchStatsData={matchStatsData}
        availablePlayers={availablePlayers}
        pictureMap={pictureMap}
        layout={layout}
        slotToEdit={slotToEdit}
        setSlotToEdit={setSlotToEdit}
        slotStats={slotStats}
        setSlotStats={setSlotStats}
        onClose={() => {
          setMatchReport(null);
          setPredictedReport(null);
          setIsEditingReport(false);
          setEditedLineup(null);
        }}
        onStartEditActual={() => {
          if (!matchReport) return;
          setEditedLineup(JSON.parse(JSON.stringify(matchReport)));
          setEditedResult(getMatchResultFromStats(matchReport, matchStatsData));
          setLineupViewMode("actual");
          setIsEditingReport(true);
          setLineupVersion((v) => v + 1);
        }}
        onSaveOneLessTeam={handleSaveOneLessTeam}
  onRemovePlayer={handleRemoveSlotPlayer}
        onCopyPredictedToActual={handleCopyPredictedToActual}
        onCancelEdit={() => {
          setIsEditingReport(false);
          setEditedLineup(null);
          if (!matchReport && predictedReport) {
            setLineupViewMode("predicted");
          }
          setLineupVersion((v) => v + 1);
        }}
        onSaveLineup={handleSaveReportLineup}
        onSaveSlot={handleSaveSlotToPitch}
      />
    </div>
  );
}

export default ModifyDashboard;