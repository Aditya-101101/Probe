import { SendIcon } from "../components/Icons.jsx";
import { useComposer } from "../hooks/useComposer.js";
import { HERO_SUGGESTIONS } from "./content.js";
import OrchestrationDiagram from "./OrchestrationDiagram.jsx";

export default function Hero({
  topicInput,
  onTopicChange,
  onStartResearch,
  isRunning,
  backendStatus,
  onOpenActiveResearch,
}) {
  const {
    composerRef,
    handleChange,
    handleSubmit,
    handleKeyDown,
    selectSuggestion,
  } = useComposer({
    maxHeight: 148,
    value: topicInput,
    onChange: onTopicChange,
    onSubmit: onStartResearch,
  });

  return (
    <section className="landing-hero">
      <div className="hero-grid">
        <div className="hero-content">
          <p className="hero-eyebrow">
            THE INTELLIGENCE OF FOUR. THE SIMPLICITY OF ONE.
          </p>
          <h1 className="hero-headline">
            Think deeper.
            <br />
            <em className="hero-headline-italic">Discover further.</em>
          </h1>
          <p className="hero-supporting">
            One question. Four intelligent agents. A world of knowledge,
            brought together.
          </p>

          <form
            id="hero-composer"
            className="hero-composer"
            onSubmit={handleSubmit}
          >
            <div className="hero-composer-shell">
              <label htmlFor="landing-topic-input" className="sr-only">
                Research topic
              </label>
              <textarea
                ref={composerRef}
                id="landing-topic-input"
                rows={1}
                className="hero-composer-textarea"
                placeholder="Ask anything worth exploring..."
                value={topicInput}
                onChange={handleChange}
                onKeyDown={handleKeyDown}
                disabled={isRunning}
              />
              <div className="hero-composer-footer">
                <div className="deep-research-indicator">
                  <span className="deep-dot" aria-hidden="true" />
                  <span>Deep Research</span>
                  <span className="deep-meta">
                    {backendStatus === "connected"
                      ? "· Live pipeline ready"
                      : backendStatus === "disconnected"
                        ? "· Backend offline"
                        : "· Checking server"}
                  </span>
                </div>
                <button
                  type="submit"
                  className="hero-submit-circle"
                  disabled={isRunning || !topicInput.trim()}
                  aria-label={
                    isRunning ? "Research in progress" : "Start research"
                  }
                >
                  {isRunning ? (
                    <span className="spinner-ring" aria-hidden="true" />
                  ) : (
                    <SendIcon size={18} />
                  )}
                </button>
              </div>
            </div>

            <div
              className="hero-suggestions"
              aria-label="Suggested research topics"
            >
              {HERO_SUGGESTIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  className="hero-suggestion-chip"
                  onClick={() => selectSuggestion(item)}
                >
                  {item}
                </button>
              ))}
            </div>
          </form>

          {isRunning && (
            <button
              type="button"
              className="hero-active-notice"
              onClick={onOpenActiveResearch}
            >
              <span className="node-pulse" aria-hidden="true" />
              <span>
                Research is running in the workspace — open live view
              </span>
            </button>
          )}
        </div>

        <OrchestrationDiagram />
      </div>
    </section>
  );
}
