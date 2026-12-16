import { RefreshIcon, TrashIcon } from "../components/Icons.jsx";

export default function SettingsPage({
  theme,
  onThemeChange,
  backendStatus,
  onCheckHealth,
  historyCount,
  onRequestClearHistory,
}) {
  return (
    <main className="view-container page-view">
      <header className="page-header">
        <div>
          <h1 className="editorial-subheading">Settings</h1>
          <p className="page-subtitle">Workspace preferences and status</p>
        </div>
      </header>

      <section className="settings-group">
        <div className="settings-row">
          <div className="settings-info">
            <span className="settings-label">Appearance</span>
            <span className="settings-desc">
              Warm cream light theme is enabled by default.
            </span>
          </div>
          <div className="theme-segmented" role="group" aria-label="Appearance">
            {["light", "dark", "system"].map((option) => (
              <button
                key={option}
                type="button"
                className={`theme-option ${theme === option ? "active" : ""}`}
                onClick={() => onThemeChange(option)}
                aria-pressed={theme === option}
              >
                {option.charAt(0).toUpperCase() + option.slice(1)}
              </button>
            ))}
          </div>
        </div>

        <div className="settings-row">
          <div className="settings-info">
            <span className="settings-label">Backend connection</span>
            <span className="settings-desc">
              {backendStatus === "connected"
                ? "FastAPI server is reachable at /api"
                : backendStatus === "disconnected"
                  ? "FastAPI server is currently unreachable"
                  : "Checking /api/health..."}
            </span>
          </div>
          <button
            type="button"
            className="secondary-button compact-btn"
            onClick={() => onCheckHealth()}
          >
            <RefreshIcon />
            <span>Check</span>
          </button>
        </div>

        <div className="settings-row">
          <div className="settings-info">
            <span className="settings-label">Saved research history</span>
            <span className="settings-desc">
              {historyCount} saved{" "}
              {historyCount === 1 ? "session" : "sessions"} stored in
              localStorage
            </span>
          </div>
          <button
            type="button"
            className="secondary-button compact-btn danger-text"
            disabled={historyCount === 0}
            onClick={onRequestClearHistory}
          >
            <TrashIcon />
            <span>Clear</span>
          </button>
        </div>
      </section>

      <section className="settings-about">
        <h2 className="section-label">About Research Studio</h2>
        <p className="settings-desc">
          Research Studio connects a React notebook interface to a four-stage
          FastAPI + LangChain pipeline (Search Agent, Reader Agent, Writer, and
          Critic) via Server-Sent Events.
        </p>
      </section>
    </main>
  );
}
