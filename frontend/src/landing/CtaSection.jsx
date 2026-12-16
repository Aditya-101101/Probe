export default function CtaSection({
  isRunning,
  onLaunchWorkspace,
  onOpenActiveResearch,
}) {
  return (
    <section
      className="landing-cta-section reveal-section"
      data-reveal
    >
      <div className="landing-cta-box">
        <h2 className="cta-headline">Stay curious.</h2>
        <p className="cta-supporting">
          The next great discovery starts with a question.
        </p>
        <button
          type="button"
          className="cta-primary-button"
          onClick={isRunning ? onOpenActiveResearch : onLaunchWorkspace}
        >
          <span>Begin your research</span>
          <span className="cta-arrow" aria-hidden="true">
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M7 17 17 7" />
              <path d="M8 7h9v9" />
            </svg>
          </span>
        </button>
      </div>
    </section>
  );
}
