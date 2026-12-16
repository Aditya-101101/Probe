import { SUGGESTED_TOPICS } from "../constants.js";
import { useComposer } from "../hooks/useComposer.js";
import { formatDateTime, formatDuration, formatElapsed } from "../utils/format.js";
import { SendIcon } from "../components/Icons.jsx";
import ConnectionPill from "../components/layout/ConnectionPill.jsx";

export default function HomePage({
  topicInput,
  onTopicChange,
  onStartResearch,
  isRunning,
  liveTopic,
  elapsedSeconds,
  history,
  backendStatus,
  onCheckHealth,
  onShowLanding,
  onOpenLiveResearch,
  onOpenHistory,
  onOpenArchive,
}) {
  const {
    composerRef,
    handleChange,
    handleSubmit,
    handleKeyDown,
    selectSuggestion,
  } = useComposer({
    maxHeight: 144,
    value: topicInput,
    onChange: onTopicChange,
    onSubmit: onStartResearch,
  });

  return (
    <main className="view-container home-view">
      <header className="mobile-top-bar">
        <button
          type="button"
          className="brand-button mobile-brand"
          onClick={onShowLanding}
          title="Return to landing overview"
        >
          Research Studio
        </button>
        <ConnectionPill backendStatus={backendStatus} onCheck={onCheckHealth} />
      </header>

      <div className="home-body">
        <div className="home-hero">
          <h1 className="editorial-heading">Explore a topic in depth.</h1>
          <p className="home-subtitle">
            Four coordinated agents search the web, read primary pages,
            synthesize findings, and review the report.
          </p>
        </div>

        {isRunning && (
          <button
            type="button"
            className="active-run-callout"
            onClick={onOpenLiveResearch}
          >
            <span className="node-pulse" aria-hidden="true" />
            <span className="active-run-copy">
              <strong>Research in progress</strong>
              <span>{liveTopic}</span>
            </span>
            <span className="active-run-time">
              {formatElapsed(elapsedSeconds)}
            </span>
          </button>
        )}

        <section className="home-section" aria-label="Suggested topics">
          <h2 className="section-label">Suggested topics</h2>
          <div className="chips-row">
            {SUGGESTED_TOPICS.map((item) => (
              <button
                key={item}
                type="button"
                className="suggestion-chip"
                onClick={() => selectSuggestion(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </section>

        {history.length > 0 && (
          <section className="home-section" aria-label="Recent research">
            <div className="section-row-header">
              <h2 className="section-label">Recent sessions</h2>
              <button
                type="button"
                className="text-button"
                onClick={onOpenHistory}
              >
                View all
              </button>
            </div>
            <div className="compact-list">
              {history.slice(0, 3).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="compact-list-row"
                  onClick={() => onOpenArchive(item)}
                >
                  <span className="compact-row-title">{item.topic}</span>
                  <span className="compact-row-meta">
                    {formatDateTime(item.createdAt)}
                    {typeof item.duration === "number"
                      ? ` · ${formatDuration(item.duration)}`
                      : ""}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>

      <form className="composer-dock" onSubmit={handleSubmit}>
        <div className="composer-box">
          <label htmlFor="research-topic-input" className="sr-only">
            Research topic
          </label>
          <textarea
            ref={composerRef}
            id="research-topic-input"
            rows={1}
            className="composer-input"
            placeholder="Enter a research topic to investigate..."
            value={topicInput}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            disabled={isRunning}
          />
          <button
            type="submit"
            className="composer-submit"
            disabled={isRunning || !topicInput.trim()}
            aria-label={isRunning ? "Research running" : "Start research"}
          >
            {isRunning ? (
              <span className="spinner-ring" aria-hidden="true" />
            ) : (
              <SendIcon />
            )}
          </button>
        </div>
        <p className="composer-hint">
          {isRunning
            ? "A research session is currently running."
            : "Press Enter to start on desktop, or tap send."}
        </p>
      </form>
    </main>
  );
}
