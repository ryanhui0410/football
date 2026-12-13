import React from "react";

function MatchChoiceModal({ choiceMatch, onClose, onViewStats, onViewReport, onEditReport }) {
  if (!choiceMatch) return null;

  return (
    <div className="choice-overlay" onClick={onClose}>
      <div className="choice-modal" onClick={(e) => e.stopPropagation()}>
        <button className="choice-close" onClick={onClose}>
          ✕
        </button>
        <h3>
  {choiceMatch.match.isPredictedOnly
    ? `Predicted Match on ${choiceMatch.match.date}`
    : `Match on ${choiceMatch.match.date}`}
</h3>
        <p className="choice-subtitle">
          What would you like to view for <strong>{choiceMatch.name}</strong>?
        </p>
        <div className="choice-buttons">
          <button className="choice-btn stats" onClick={onViewStats}>
            📊 <span>View Individual Stats</span>
          </button>
          <button className="choice-btn report" onClick={onViewReport}>
            ⚽ <span>View Match Report</span>
          </button>
          <button className="choice-btn edit-report" onClick={onEditReport}>
            ✏️ <span>Edit Match Report</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default MatchChoiceModal;