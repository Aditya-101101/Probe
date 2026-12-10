import { useEffect, useRef, useState } from "react";
import { CheckIcon, SendIcon } from "./components/Icons.jsx";

const HERO_SUGGESTIONS = [
  "Solid-state battery breakthroughs",
  "Local-first software architecture",
  "Small modular nuclear reactors",
  "AI agents in clinical workflows",
];

const AGENT_NODES = [
  {
    id: "search",
    step: "01",
    verb: "Discover",
    name: "Search Agent",
    x: 96,
    y: 88,
    dx: -114,
    dy: -102,
    summary:
      "Queries the live web with focused prompts and preserves titles, URLs, and key findings.",
  },
  {
    id: "reader",
    step: "02",
    verb: "Understand",
    name: "Reader Agent",
    x: 324,
    y: 88,
    dx: 114,
    dy: -102,
    summary:
      "Selects a relevant public webpage from search results, scrapes its text, and extracts core facts.",
  },
  {
    id: "writer",
    step: "03",
    verb: "Synthesize",
    name: "Writer",
    x: 324,
    y: 292,
    dx: 114,
    dy: 102,
    summary:
      "Combines search findings and scraped context into a structured Markdown report streamed live.",
  },
  {
    id: "critic",
    step: "04",
    verb: "Evaluate",
    name: "Critic",
    x: 96,
    y: 292,
    dx: -114,
    dy: 102,
    summary:
      "Reviews the completed report with a score out of 10, concrete strengths, and improvement areas.",
  },
];

const PREVIEW_TABS = [
  { id: "report", label: "Research Report" },
  { id: "sources", label: "Sources" },
  { id: "activity", label: "Agent Activity" },
  { id: "critic", label: "Critic Review" },
];

const HOW_IT_WORKS_STEPS = [
  {
    id: "discover",
    number: "01",
    title: "Discover",
    agent: "Search Agent",
    short: "Find relevant information across the web.",
    detail:
      "A ReAct search agent formulates a focused query through Tavily search, collecting article titles, URLs, and concise snippets for downstream synthesis.",
  },
  {
    id: "understand",
    number: "02",
    title: "Understand",
    agent: "Reader Agent",
    short: "Extract meaningful content from selected sources.",
    detail:
      "The reader agent chooses a high-signal public URL from the search output, fetches and parses its webpage text, and distills key facts while treating page content as untrusted data.",
  },
  {
    id: "synthesize",
    number: "03",
    title: "Synthesize",
    agent: "Writer",
    short: "Transform gathered information into structured research.",
    detail:
      "An LCEL writing chain streams a Markdown report organized into an Introduction, Key Findings, Conclusion, and Sources—ready to read, copy, or export.",
  },
  {
    id: "evaluate",
    number: "04",
    title: "Evaluate",
    agent: "Critic",
    short: "Review the report and identify areas for improvement.",
    detail:
      "A structured critic chain scores the generated report, highlights concrete strengths, points out gaps to inspect further, and delivers a concise verdict.",
  },
];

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

export default function LandingPage({
  topicInput,
  onTopicChange,
  onStartResearch,
  isRunning,
  backendStatus,
  onLaunchWorkspace,
  onOpenActiveResearch,
  historyCount,
}) {
  const [scrolled, setScrolled] = useState(false);
  const [autoNodeIndex, setAutoNodeIndex] = useState(0);
  const [pinnedNodeId, setPinnedNodeId] = useState(null);
  const [hoveredNodeId, setHoveredNodeId] = useState(null);
  const [previewTab, setPreviewTab] = useState("report");
  const [activeStepId, setActiveStepId] = useState("discover");

  const composerRef = useRef(null);
  const pageRef = useRef(null);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 14);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (pinnedNodeId || hoveredNodeId) {
      return undefined;
    }
    const reduced =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      return undefined;
    }
    const interval = window.setInterval(() => {
      setAutoNodeIndex((prev) => (prev + 1) % AGENT_NODES.length);
    }, 2600);
    return () => window.clearInterval(interval);
  }, [pinnedNodeId, hoveredNodeId]);

  useEffect(() => {
    const root = pageRef.current;
    if (!root) return undefined;

    const sections = root.querySelectorAll("[data-reveal]");
    if (
      typeof IntersectionObserver === "undefined" ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      sections.forEach((el) => el.classList.add("is-visible"));
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -30px 0px" }
    );

    sections.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const resizeComposer = (el) => {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 148)}px`;
  };

  const handleSuggestionClick = (suggestion) => {
    onTopicChange(suggestion);
    window.requestAnimationFrame(() => {
      if (composerRef.current) {
        composerRef.current.focus();
        resizeComposer(composerRef.current);
      }
    });
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    onStartResearch(topicInput);
  };

  const handleKeyDown = (event) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent?.isComposing) {
      return;
    }
    const isFinePointer = window.matchMedia?.("(pointer: fine)").matches;
    if (isFinePointer) {
      event.preventDefault();
      onStartResearch(topicInput);
    }
  };

  const activeNodeId =
    hoveredNodeId || pinnedNodeId || AGENT_NODES[autoNodeIndex].id;
  const activeNode =
    AGENT_NODES.find((node) => node.id === activeNodeId) || AGENT_NODES[0];
  const activeHowStep =
    HOW_IT_WORKS_STEPS.find((step) => step.id === activeStepId) ||
    HOW_IT_WORKS_STEPS[0];

  return (
    <div className="landing-page" ref={pageRef}>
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

      <main id="top" className="landing-main">
        {/* Hero & Interactive Orchestration */}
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
                    onChange={(e) => {
                      onTopicChange(e.target.value);
                      resizeComposer(e.target);
                    }}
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
                      onClick={() => handleSuggestionClick(item)}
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

            <div
              className="hero-visual-panel"
              aria-label="Conceptual multi-agent orchestration diagram"
            >
              <div className="visual-panel-header">
                <span className="visual-badge">Conceptual architecture</span>
                <span className="visual-hint">Tap or hover a node</span>
              </div>

              <svg
                viewBox="0 0 420 380"
                className="orchestration-svg"
                role="img"
                aria-label="Central research intelligence connected to Search, Reader, Writer, and Critic agents"
              >
                <circle
                  cx="210"
                  cy="190"
                  r="148"
                  className="orbit-ring orbit-outer"
                />
                <circle
                  cx="210"
                  cy="190"
                  r="98"
                  className="orbit-ring orbit-inner"
                />
                <circle
                  cx="210"
                  cy="190"
                  r="148"
                  className="orbit-flow-ring"
                />

                {AGENT_NODES.map((node) => {
                  const isActive = node.id === activeNodeId;
                  return (
                    <g key={`link-${node.id}`}>
                      <line
                        x1="210"
                        y1="190"
                        x2={node.x}
                        y2={node.y}
                        className={`agent-connector ${isActive ? "is-active" : ""}`}
                      />
                      <circle
                        cx="210"
                        cy="190"
                        r="3.8"
                        className={`data-particle ${isActive ? "is-active" : ""}`}
                        style={{
                          "--tx": `${node.dx * 0.72}px`,
                          "--ty": `${node.dy * 0.72}px`,
                        }}
                      />
                    </g>
                  );
                })}

                {/* Central Research Intelligence Node */}
                <g className="central-node">
                  <circle cx="210" cy="190" r="46" className="central-halo" />
                  <circle cx="210" cy="190" r="36" className="central-core" />
                  <text x="210" y="186" className="central-title">
                    Research
                  </text>
                  <text x="210" y="202" className="central-subtitle">
                    Studio
                  </text>
                </g>

                {AGENT_NODES.map((node) => {
                  const isActive = node.id === activeNodeId;
                  return (
                    <g
                      key={node.id}
                      className={`agent-node-group ${isActive ? "is-active" : ""}`}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isActive}
                      aria-label={`${node.verb} — ${node.name}`}
                      onClick={() =>
                        setPinnedNodeId((prev) =>
                          prev === node.id ? null : node.id
                        )
                      }
                      onMouseEnter={() => setHoveredNodeId(node.id)}
                      onMouseLeave={() => setHoveredNodeId(null)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setPinnedNodeId((prev) =>
                            prev === node.id ? null : node.id
                          );
                        }
                      }}
                    >
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r="38"
                        className="agent-hit-target"
                      />
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r="30"
                        className="agent-node-bg"
                      />
                      <text x={node.x} y={node.y - 3} className="agent-node-verb">
                        {node.verb}
                      </text>
                      <text x={node.x} y={node.y + 12} className="agent-node-name">
                        {node.name}
                      </text>
                    </g>
                  );
                })}
              </svg>

              <div className="node-selector-pills" role="group" aria-label="Select agent stage">
                {AGENT_NODES.map((node) => {
                  const isActive = node.id === activeNodeId;
                  return (
                    <button
                      key={node.id}
                      type="button"
                      className={`node-pill ${isActive ? "is-active" : ""}`}
                      onClick={() =>
                        setPinnedNodeId((prev) =>
                          prev === node.id ? null : node.id
                        )
                      }
                    >
                      <span>{node.step}</span>
                      <span>{node.verb}</span>
                    </button>
                  );
                })}
              </div>

              <div className="node-caption" aria-live="polite">
                <div className="node-caption-head">
                  <strong>
                    {activeNode.verb} — {activeNode.name}
                  </strong>
                  {pinnedNodeId && (
                    <button
                      type="button"
                      className="text-button compact-link"
                      onClick={() => setPinnedNodeId(null)}
                    >
                      Resume cycle
                    </button>
                  )}
                </div>
                <p>{activeNode.summary}</p>
              </div>
            </div>
          </div>
        </section>

        {/* Product Demonstration */}
        <section className="landing-section reveal-section" data-reveal>
          <div className="section-intro">
            <span className="visual-badge">Product preview · Sample output</span>
            <h2 className="section-heading">Beyond the search bar.</h2>
            <p className="section-subtitle">
              Don&apos;t just find information. Understand it.
            </p>
          </div>

          <div className="preview-frame">
            <div className="preview-frame-header">
              <div>
                <div className="preview-status-row">
                  <span className="status-badge badge-done">Completed</span>
                  <span className="preview-duration">28.4s · Illustrative preview</span>
                </div>
                <h3 className="preview-topic">
                  Solid-state battery breakthroughs and commercial timelines
                </h3>
              </div>

              <div
                className="preview-tabs"
                role="tablist"
                aria-label="Workspace preview tabs"
              >
                {PREVIEW_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={previewTab === tab.id}
                    className={`preview-tab ${previewTab === tab.id ? "active" : ""}`}
                    onClick={() => setPreviewTab(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="preview-frame-body" role="tabpanel">
              {previewTab === "report" && (
                <article className="preview-report">
                  <h4>Introduction</h4>
                  <p>
                    Solid-state batteries replace liquid organic electrolytes
                    with ceramic, sulfide, or polymer separators—raising energy
                    density potential while reducing thermal runaway risk.
                  </p>
                  <h4>Key Findings</h4>
                  <ul>
                    <li>
                      <strong>Sulfide &amp; oxide pathways:</strong> Automakers
                      are piloting pilot-line sulfide cells targeting faster
                      charge acceptance and lower stack pressure.
                    </li>
                    <li>
                      <strong>Manufacturing bottlenecks:</strong> Dry-room
                      humidity control and uniform solid-electrolyte interfaces
                      remain the primary cost hurdles before mass-market packs.
                    </li>
                  </ul>
                  <p className="preview-footnote">
                    Generated progressively in Markdown with automatic table of
                    contents, copy, download, and share actions.
                  </p>
                </article>
              )}

              {previewTab === "sources" && (
                <div className="preview-sources">
                  <div className="preview-source-row">
                    <div className="preview-source-meta">
                      <span className="source-domain">nature.com</span>
                      <span className="scraped-badge">Scraped</span>
                    </div>
                    <strong>
                      Interface stability in solid-state lithium metal cells
                    </strong>
                    <p>
                      Peer-reviewed synthesis examining dendrite suppression and
                      stack-pressure tolerances across sulfide electrolytes.
                    </p>
                  </div>
                  <div className="preview-source-row">
                    <div className="preview-source-meta">
                      <span className="source-domain">energy.gov</span>
                    </div>
                    <strong>
                      Next-generation battery manufacturing scale-up report
                    </strong>
                    <p>
                      Overview of dry-coating processes and pilot cell yield
                      benchmarks across North American facilities.
                    </p>
                  </div>
                  <div className="preview-source-row">
                    <div className="preview-source-meta">
                      <span className="source-domain">iea.org</span>
                    </div>
                    <strong>Global EV Outlook: Battery chemistry trends</strong>
                    <p>
                      Comparative outlook on LFP, high-nickel, and emerging
                      solid-state commercialization windows.
                    </p>
                  </div>
                </div>
              )}

              {previewTab === "activity" && (
                <ol className="preview-activity-list">
                  <li>
                    <span className="preview-act-dot done" />
                    <div>
                      <strong>Search Agent completed</strong>
                      <span>Querying live web sources · 4.1s</span>
                    </div>
                  </li>
                  <li>
                    <span className="preview-act-dot done" />
                    <div>
                      <strong>Reader Agent completed</strong>
                      <span>Extracted primary page facts · 5.8s</span>
                    </div>
                  </li>
                  <li>
                    <span className="preview-act-dot done" />
                    <div>
                      <strong>Writer completed</strong>
                      <span>Streamed structured Markdown report · 13.9s</span>
                    </div>
                  </li>
                  <li>
                    <span className="preview-act-dot done" />
                    <div>
                      <strong>Critic completed</strong>
                      <span>Evaluated depth, balance, and citations · 4.6s</span>
                    </div>
                  </li>
                </ol>
              )}

              {previewTab === "critic" && (
                <div className="preview-critic">
                  <div className="preview-score-card">
                    <svg width="72" height="72" viewBox="0 0 84 84" aria-hidden="true">
                      <circle
                        cx="42"
                        cy="42"
                        r="34"
                        stroke="#EFD5B2"
                        strokeWidth="7"
                        fill="none"
                      />
                      <circle
                        cx="42"
                        cy="42"
                        r="34"
                        stroke="#A56A3E"
                        strokeWidth="7"
                        fill="none"
                        strokeDasharray="213.6"
                        strokeDashoffset="32"
                        strokeLinecap="round"
                        transform="rotate(-90 42 42)"
                      />
                    </svg>
                    <div>
                      <span className="preview-score-num">8.5 / 10</span>
                      <p>
                        Clear trade-off analysis between sulfide and oxide
                        designs with direct source links.
                      </p>
                    </div>
                  </div>
                  <div className="preview-critic-cols">
                    <div>
                      <strong>Strengths</strong>
                      <ul>
                        <li>Separates lab metrics from manufacturing constraints</li>
                        <li>Preserves primary technical URLs</li>
                      </ul>
                    </div>
                    <div>
                      <strong>Areas to Improve</strong>
                      <ul>
                        <li>Add cost-per-kWh estimates if available</li>
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Feature Bento Layout */}
        <section
          id="features"
          className="landing-section reveal-section"
          data-reveal
        >
          <div className="section-intro">
            <span className="visual-badge">Capabilities</span>
            <h2 className="section-heading">Built for real inquiry.</h2>
            <p className="section-subtitle">
              Every stage stays transparent, inspectable, and grounded in what
              the pipeline actually outputs.
            </p>
          </div>

          <div className="bento-grid">
            <article className="bento-card bento-span-7">
              <div className="bento-visual bento-pipeline">
                {AGENT_NODES.map((node) => (
                  <div key={node.id} className="bento-stage-chip">
                    <span className="bento-stage-dot">
                      <CheckIcon size={11} />
                    </span>
                    <span className="bento-stage-label">{node.name}</span>
                  </div>
                ))}
              </div>
              <h3>Research that thinks in stages</h3>
              <p>
                Follow Search, Reader, Writer, and Critic in a compact vertical
                timeline with actual per-stage execution durations.
              </p>
            </article>

            <article className="bento-card bento-span-5">
              <div className="bento-visual bento-sources">
                <div className="mini-source-pill">
                  <span>nature.com</span>
                  <span className="scraped-badge">Scraped</span>
                </div>
                <div className="mini-source-pill">
                  <span>arxiv.org</span>
                  <span className="mini-url-tag">URL</span>
                </div>
                <div className="mini-source-pill">
                  <span>iea.org</span>
                  <span className="mini-url-tag">URL</span>
                </div>
              </div>
              <h3>The web, distilled</h3>
              <p>
                Inspect discovered domains, search snippets, and scraped page
                summaries in dedicated detail sheets.
              </p>
            </article>

            <article className="bento-card bento-span-5">
              <div className="bento-visual bento-writing">
                <span className="mini-serif-title">Key Findings</span>
                <div className="mini-prose-lines">
                  <span />
                  <span className="short" />
                </div>
                <span className="mini-stream-pill">Streaming Markdown</span>
              </div>
              <h3>Watch knowledge take shape</h3>
              <p>
                Reports stream token-by-token via SSE with generated table of
                contents, Markdown export, and native sharing.
              </p>
            </article>

            <article className="bento-card bento-span-7">
              <div className="bento-visual bento-critic">
                <span className="mini-score-badge">8.5 / 10</span>
                <div className="mini-critic-pills">
                  <span>Strengths</span>
                  <span>Areas to improve</span>
                  <span>Final verdict</span>
                </div>
              </div>
              <h3>An answer that gets questioned</h3>
              <p>
                Every finished report receives a structured Critic review
                highlighting strong arguments and areas worth scrutinizing.
              </p>
            </article>

            <article className="bento-card bento-span-6">
              <div className="bento-visual bento-history">
                <div className="mini-history-row">
                  <span>Local-first architecture</span>
                  <span>24.1s</span>
                </div>
                <div className="mini-history-row">
                  <span>CRISPR trial updates</span>
                  <span>31.6s</span>
                </div>
              </div>
              <h3>Your curiosity, remembered</h3>
              <p>
                Completed sessions save locally in your browser
                {historyCount > 0
                  ? ` (${historyCount} currently saved)`
                  : ""}{" "}
                so you can search and reopen past reports offline.
              </p>
            </article>

            <article className="bento-card bento-span-6">
              <div className="bento-visual bento-mobile">
                <div className="mini-phone-shell">
                  <div className="mini-phone-bar" />
                  <div className="mini-phone-lines">
                    <span />
                    <span className="short" />
                  </div>
                  <div className="mini-phone-nav">
                    <span>Home</span>
                    <span className="active">Research</span>
                    <span>History</span>
                    <span>Settings</span>
                  </div>
                </div>
              </div>
              <h3>Research anywhere</h3>
              <p>
                Designed mobile-first with bottom navigation, safe-area support,
                and bottom sheets that keep active pipelines uninterrupted.
              </p>
            </article>
          </div>
        </section>

        {/* Interactive How It Works Section */}
        <section
          id="how-it-works"
          className="landing-section reveal-section"
          data-reveal
        >
          <div className="section-intro">
            <span className="visual-badge">Workflow</span>
            <h2 className="section-heading">From a question to understanding.</h2>
            <p className="section-subtitle">
              Select any stage to see how the four agents collaborate.
            </p>
          </div>

          <div className="stepper-layout">
            <div className="stepper-track" role="tablist" aria-label="Research stages">
              {HOW_IT_WORKS_STEPS.map((step) => {
                const isSelected = step.id === activeStepId;
                return (
                  <button
                    key={step.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={`stepper-step ${isSelected ? "is-selected" : ""}`}
                    onClick={() => setActiveStepId(step.id)}
                  >
                    <span className="stepper-index">{step.number}</span>
                    <span className="stepper-copy">
                      <strong>
                        {step.number} — {step.title}
                      </strong>
                      <span>{step.short}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="stepper-detail-panel" role="tabpanel">
              <div className="stepper-detail-top">
                <span className="stepper-detail-badge">
                  Stage {activeHowStep.number} · {activeHowStep.agent}
                </span>
                <h3>{activeHowStep.title}</h3>
              </div>
              <p>{activeHowStep.detail}</p>
            </div>
          </div>
        </section>

        {/* Final Call to Action */}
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
      </main>
    </div>
  );
}
