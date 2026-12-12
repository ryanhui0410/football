import React from "react";

function FilterBar({
  activeFilter,
  expandedGroup,
  selectedGroupPlayer,
  filterGroups,
  groupPlayerNames,
  onSelectAll,
  onSelectPlayer,
  onToggleGroup,
  onSelectGroupPlayer,
}) {
  return (
    <div className="md-filter-bar">
      <span className="md-filter-label">Filter by Player:</span>
      <div className="md-filter-pills">
        <button
          className={`md-pill ${activeFilter === "All" && !selectedGroupPlayer ? "active" : ""}`}
          onClick={onSelectAll}
        >
          All
        </button>

        <button
          className={`md-pill ${activeFilter === "Ryan" ? "active" : ""}`}
          onClick={() => onSelectPlayer("Ryan")}
        >
          Ryan
        </button>

        <button
          className={`md-pill ${activeFilter === "Darren" ? "active" : ""}`}
          onClick={() => onSelectPlayer("Darren")}
        >
          Darren
        </button>

        {filterGroups.map((group) => {
          const isExpanded = expandedGroup === group;
          const isGroupActive = activeFilter === group;
          return (
            <button
              key={group}
              className={`md-pill ${isGroupActive || isExpanded ? "active" : ""}`}
              onClick={() => onToggleGroup(group)}
            >
              {group}
            </button>
          );
        })}
      </div>

      {expandedGroup && groupPlayerNames.length > 0 && (
        <div className="md-others-list">
          <button
            className={`md-pill md-pill-sm ${!selectedGroupPlayer ? "active" : ""}`}
            onClick={() => onSelectGroupPlayer(null)}
          >
            All {expandedGroup}
          </button>
          {groupPlayerNames.map((name) => (
            <button
              key={name}
              className={`md-pill md-pill-sm ${selectedGroupPlayer === name ? "active" : ""}`}
              onClick={() => onSelectGroupPlayer(name)}
            >
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default FilterBar;