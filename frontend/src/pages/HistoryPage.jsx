import { MoreIcon, SearchIcon } from "../components/Icons.jsx";
import { formatDateTime, formatDuration } from "../utils/format.js";

export default function HistoryPage({
  historyCount,
  filteredHistory,
  historyQuery,
  onQueryChange,
  onOpenArchive,
  onOpenItemActions,
  onRequestClearAll,
}) {
  return (
    <main className="view-container page-view">
      <header className="page-header">
        <div>
          <h1 className="editorial-subheading">History</h1>
          <p className="page-subtitle">
            Saved locally in this browser ({historyCount})
          </p>
        </div>
        {historyCount > 0 && (
          <button
            type="button"
            className="text-button danger-text"
            onClick={onRequestClearAll}
          >
            Clear all
          </button>
        )}
      </header>

      {historyCount > 0 && (
        <div className="search-field-wrap">
          <SearchIcon />
          <label htmlFor="history-search" className="sr-only">
            Search saved research topics
          </label>
          <input
            id="history-search"
            type="search"
            className="search-field"
            placeholder="Search saved topics..."
            value={historyQuery}
            onChange={(e) => onQueryChange(e.target.value)}
          />
        </div>
      )}

      {historyCount === 0 ? (
        <div className="empty-panel">
          <p className="empty-title">No saved sessions yet</p>
          <p className="empty-description">
            Completed research sessions are stored automatically in your browser
            so you can reopen them offline.
          </p>
        </div>
      ) : filteredHistory.length === 0 ? (
        <div className="empty-panel">
          <p className="empty-title">No matching sessions</p>
          <p className="empty-description">Try a different search keyword.</p>
        </div>
      ) : (
        <div className="history-list" role="list">
          {filteredHistory.map((item) => (
            <div key={item.id} className="history-row" role="listitem">
              <button
                type="button"
                className="history-row-main"
                onClick={() => onOpenArchive(item)}
              >
                <span className="history-row-title">{item.topic}</span>
                <span className="history-row-meta">
                  {formatDateTime(item.createdAt)}
                  {typeof item.duration === "number"
                    ? ` · ${formatDuration(item.duration)}`
                    : ""}
                </span>
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={`Actions for ${item.topic}`}
                onClick={() => onOpenItemActions(item)}
              >
                <MoreIcon />
              </button>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
