import { RESEARCH_TABS } from "../../constants.js";
import { formatDateTime, formatDuration, formatElapsed } from "../../utils/format.js";
import { StopIcon } from "../Icons.jsx";

export default function ResearchHeader({
  displayedSession,
  runningStage,
  elapsedSeconds,
  liveIsRunning,
  activeTab,
  onSelectTab,
  onBackToLive,
  onStopStream,
  onNewTopic,
}) {
  return (
    <header className="research-sticky-header">
      <div className="research-header-top">
        <div className="research-title-group">
          <div className="research-status-line">
            {displayedSession.isArchived ? (
              <span className="status-badge badge-archived">
                Archived · {formatDateTime(displayedSession.createdAt)}
              </span>
            ) : displayedSession.isRunning ? (
              <span className="status-badge badge-running">
                <span className="node-pulse" aria-hidden="true" />
                <span>
                  {runningStage ? `${runningStage.label}` : "Starting pipeline"}
                </span>
              </span>
            ) : displayedSession.error ? (
              <span className="status-badge badge-error">Attention needed</span>
            ) : displayedSession.stoppedByUser ? (
              <span className="status-badge badge-muted">Stream stopped</span>
            ) : (
              <span className="status-badge badge-done">Completed</span>
            )}

            <span className="header-timer">
              {displayedSession.isRunning
                ? formatElapsed(elapsedSeconds)
                : displayedSession.totalDuration !== null
                  ? formatDuration(displayedSession.totalDuration)
                  : ""}
            </span>
          </div>
          <h1 className="research-topic-title">{displayedSession.topic}</h1>
        </div>

        <div className="research-header-actions">
          {displayedSession.isArchived && liveIsRunning && (
            <button
              type="button"
              className="secondary-button compact-btn"
              onClick={onBackToLive}
            >
              Back to live
            </button>
          )}
          {!displayedSession.isArchived && displayedSession.isRunning && (
            <button
              type="button"
              className="secondary-button compact-btn"
              onClick={onStopStream}
              title="Stop listening to stream in browser"
            >
              <StopIcon />
              <span>Stop</span>
            </button>
          )}
          {!displayedSession.isRunning && (
            <button
              type="button"
              className="secondary-button compact-btn"
              onClick={onNewTopic}
            >
              New topic
            </button>
          )}
        </div>
      </div>

      <div className="segmented-tabs" role="tablist" aria-label="Research sections">
        {RESEARCH_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`segmented-tab ${activeTab === tab.id ? "active" : ""}`}
            onClick={() => onSelectTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
    </header>
  );
}
