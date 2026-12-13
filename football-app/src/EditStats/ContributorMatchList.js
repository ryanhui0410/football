import React from "react";
import {
  getFmRatingClass,
  getRatingBgColor,
  getWinLossLetter,
  parseDate,
  splitSymbols,
} from "./modifyHelpers";

function ContributorMatchList({ contributor, onSelectMatch }) {
  const sortedMatches = [...contributor.matches].sort(
    (a, b) => parseDate(b.date) - parseDate(a.date)
  );

  return (
    <div className="md-contributor-section">
      <div className="md-contributor-header">
        <h2 className="md-contributor-name">{contributor.name}</h2>
        <span className="md-match-count">{sortedMatches.length} Matches</span>
      </div>

      <table className="md-table">
        <thead className="md-thead">
          <tr>
            <th className="md-th md-th-date">Date & Location</th>
            <th className="md-th md-th-result center">Match Result</th>
            <th className="md-th md-th-contrib center">Contributions</th>
            <th className="md-th md-th-rating center">Rating</th>
            <th className="md-th md-th-action center">Action</th>
          </tr>
        </thead>
        <tbody className="md-tbody">
          {sortedMatches.map((match, idx) => (
            <tr
              key={idx}
              className="md-row"
              onClick={() => onSelectMatch({ match, name: contributor.name })}
            >
              <td className="md-td" data-label="Date & Location">
                <div className="md-date">{match.date}</div>
                <div className="md-location">📍 {match.location || "Unknown"}</div>
              </td>
              <td className="md-td center" data-label="Match Result">
      <span
        style={{
          fontWeight: 700,
          color: match.isPredictedOnly ? "#7c3aed" : "#0f172a",
        }}
      >
        {match.isPredictedOnly ? "Predicted" : match.matchResult || "—"}
      </span>
    </td>
              <td className="md-td center" data-label="Contributions">
                {match.symbol ? (
                  <div className="md-symbols-wrapper">
                    {splitSymbols(match.symbol).map((row, rowIdx) => (
                      <div key={rowIdx} className="md-symbols-row">
                        {row.map((ch, i) => (
                          <span key={i} className="md-symbol-icon">
                            {ch}
                          </span>
                        ))}
                      </div>
                    ))}
                  </div>
                ) : (
                  <span className="md-symbols empty">No symbols</span>
                )}
              </td>
              <td className="md-td center" data-label="Rating">
                {match.manOfTheMatch ? (
                  <span className="md-rating-motm-wrapper">
                    <span
                      className="md-rating md-rating-motm"
                      style={{ backgroundColor: "#2563eb", color: "#ffffff" }}
                    >
                      ⭐ {match.rating || "—"}
                    </span>
                  </span>
                ) : (
                  <span
                    className="md-rating"
                    style={{ backgroundColor: getRatingBgColor(match.rating), color: "#ffffff" }}
                  >
                    {match.rating || "—"}
                  </span>
                )}
              </td>
              <td className="md-td center" data-label="Action">
                <span className="md-actions-hint">Tap row →</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="fm-list">
        {sortedMatches.map((match, idx) => {
          const goals = Math.max(0, (match.goalContribution || 0) - (match.assist || 0));
          const assists = match.assist || 0;
          const wlLetter = getWinLossLetter(match.winLoss);
          const isMotm = !!match.manOfTheMatch;

          return (
            <div
              key={`fm-${idx}`}
              className="fm-row"
              onClick={() => onSelectMatch({ match, name: contributor.name })}
            >
              <div className="fm-row-top">
                <span className="fm-date">{match.date}</span>
                <span className="fm-location">📍 {match.location || "Unknown"}</span>
              </div>
              <div className="fm-row-main">
                <div className="fm-left">
                  {wlLetter && (
                    <span className={`fm-wl fm-wl-${wlLetter.toLowerCase()}`}>{wlLetter}</span>
                  )}
                  <span
  className="fm-score"
  style={match.isPredictedOnly ? { color: "#7c3aed", fontWeight: 700 } : undefined}
>
  {match.isPredictedOnly ? "Predicted" : match.matchResult || "—"}
</span>
                </div>
                <div className="fm-right">
                  {goals > 0 && (
                    <span className="fm-icons fm-goals" title={`${goals} goal(s)`}>
                      {[...Array(goals)].map((_, i) => (
                        <span key={`g-${i}`} className="fm-icon">
                          ⚽
                        </span>
                      ))}
                    </span>
                  )}
                  {assists > 0 && (
                    <span className="fm-icons fm-assists" title={`${assists} assist(s)`}>
                      {[...Array(assists)].map((_, i) => (
                        <span key={`a-${i}`} className="fm-icon">
                          👟
                        </span>
                      ))}
                    </span>
                  )}
                  {goals === 0 && assists === 0 && <span className="fm-ga fm-none">—</span>}
                  <span className={`fm-rating-box ${getFmRatingClass(match.rating, isMotm)}`}>
                    {isMotm ? `⭐ ${match.rating || "—"}` : match.rating || "—"}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default ContributorMatchList;