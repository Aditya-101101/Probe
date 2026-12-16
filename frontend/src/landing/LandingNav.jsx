import { useEffect, useState } from "react";

function StudioLogoMark() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="landing-logo-mark"
    >
      <circle cx="14" cy="14" r="12" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="14" cy="14" r="4.5" stroke="#A56A3E" strokeWidth="1.5" />
      <path
        d="M14 2v5M14 21v5M2 14h5M21 14h5"
        stroke="#D7A56D"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function LandingNav({
  isRunning,
  onLaunchWorkspace,
  onOpenActiveResearch,
}) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 14);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={`landing-nav ${scrolled ? "is-scrolled" : ""}`}>
      <div className="landing-nav-inner">
        <a
          href="#top"
          className="landing-brand"
          aria-label="Research Studio home"
        >
          <StudioLogoMark />
          <span className="landing-wordmark text-lg">Probe</span>
        </a>

        <nav className="landing-nav-links" aria-label="Landing navigation">
          <a href="#how-it-works" className="landing-nav-link">
            How it works
          </a>
          <a href="#features" className="landing-nav-link">
            Features
          </a>
          <button
            type="button"
            className="landing-launch-pill"
            onClick={isRunning ? onOpenActiveResearch : onLaunchWorkspace}
          >
            {isRunning && <span className="nav-live-dot-inline" aria-hidden="true" />}
            <span>{isRunning ? "Active Research" : "Launch Workspace"}</span>
          </button>
        </nav>
      </div>
    </header>
  );
}
