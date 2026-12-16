import { NAV_ITEMS } from "../../constants.js";
import { formatElapsed } from "../../utils/format.js";
import {
  HistoryIcon,
  HomeIcon,
  ResearchIcon,
  SettingsIcon,
} from "../Icons.jsx";
import ConnectionPill from "./ConnectionPill.jsx";

const NAV_ICONS = {
  home: HomeIcon,
  research: ResearchIcon,
  history: HistoryIcon,
  settings: SettingsIcon,
};

export default function Sidebar({
  activeView,
  isRunning,
  elapsedSeconds,
  backendStatus,
  onShowLanding,
  onSelectView,
  onOpenLiveResearch,
  onCheckHealth,
}) {
  return (
    <aside className="desktop-sidebar" aria-label="Primary navigation">
      <div className="sidebar-brand">
        <button
          type="button"
          className="brand-button brand-title"
          onClick={onShowLanding}
          title="Return to landing overview"
        >
          Research Studio
        </button>
        <ConnectionPill backendStatus={backendStatus} onCheck={onCheckHealth} />
      </div>

      <nav className="sidebar-nav">
        {NAV_ITEMS.map(({ id, label }) => {
          const Icon = NAV_ICONS[id];
          const isActive = activeView === id;
          const showLiveDot = id === "research" && isRunning;
          return (
            <button
              key={id}
              type="button"
              className={`sidebar-nav-item ${isActive ? "active" : ""}`}
              onClick={() => onSelectView(id)}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon size={19} />
              <span>{label}</span>
              {showLiveDot && <span className="nav-live-dot" aria-label="Running" />}
            </button>
          );
        })}
      </nav>

      {isRunning && activeView !== "research" && (
        <button
          type="button"
          className="sidebar-live-banner"
          onClick={onOpenLiveResearch}
        >
          <span className="node-pulse" aria-hidden="true" />
          <span className="sidebar-live-text">
            <strong>Research running</strong>
            <span>{formatElapsed(elapsedSeconds)}</span>
          </span>
        </button>
      )}
    </aside>
  );
}
