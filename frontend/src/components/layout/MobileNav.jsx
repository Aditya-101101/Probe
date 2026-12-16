import { NAV_ITEMS } from "../../constants.js";
import {
  HistoryIcon,
  HomeIcon,
  ResearchIcon,
  SettingsIcon,
} from "../Icons.jsx";

const NAV_ICONS = {
  home: HomeIcon,
  research: ResearchIcon,
  history: HistoryIcon,
  settings: SettingsIcon,
};

export default function MobileNav({ activeView, isRunning, onSelectView }) {
  return (
    <nav className="mobile-bottom-nav" aria-label="Primary navigation">
      {NAV_ITEMS.map(({ id, label }) => {
        const Icon = NAV_ICONS[id];
        const isActive = activeView === id;
        const showLiveDot = id === "research" && isRunning;
        return (
          <button
            key={id}
            type="button"
            className={`bottom-nav-item ${isActive ? "active" : ""}`}
            onClick={() => onSelectView(id)}
            aria-current={isActive ? "page" : undefined}
          >
            <span className="bottom-nav-icon-wrap">
              <Icon size={20} />
              {showLiveDot && <span className="nav-live-dot" aria-label="Running" />}
            </span>
            <span className="bottom-nav-label">{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
