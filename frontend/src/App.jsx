import { useCallback, useEffect, useRef, useState } from "react";
import { checkHealth, streamResearch } from "./api.js";
import LandingPage from "./LandingPage.jsx";
import "./LandingPage.css";
import BottomSheet from "./components/BottomSheet.jsx";
import {
  AlertIcon,
  HistoryIcon,
  HomeIcon,
  MoreIcon,
  RefreshIcon,
  ResearchIcon,
  SearchIcon,
  SendIcon,
  SettingsIcon,
  StopIcon,
  TrashIcon,
} from "./components/Icons.jsx";
import {
  ActivityView,
  AgentTimeline,
  ReportView,
  ReviewView,
  SourceDetailsSheetBody,
  SourcesView,
  STAGES,
} from "./components/ResearchViews.jsx";
import {
  applyTheme,
  extractHeadings,
  formatDateTime,
  formatDuration,
  formatElapsed,
  loadHistory,
  loadTheme,
  saveHistory,
  saveTheme,
  slugifyFilename,
} from "./utils.js";

const SUGGESTED_TOPICS = [
  "Solid-state battery breakthroughs",
  "Local-first software architecture",
  "Small modular nuclear reactors",
  "AI agents in clinical workflows",
];

const NAV_ITEMS = [
  { id: "home", label: "Home", Icon: HomeIcon },
  { id: "research", label: "Research", Icon: ResearchIcon },
  { id: "history", label: "History", Icon: HistoryIcon },
  { id: "settings", label: "Settings", Icon: SettingsIcon },
];

const RESEARCH_TABS = [
  { id: "report", label: "Report" },
  { id: "sources", label: "Sources" },
  { id: "activity", label: "Activity" },
  { id: "review", label: "Review" },
];

const STAGE_START_LABELS = {
  search: "Search Agent started",
  reader: "Reader Agent started",
  writer: "Report generation started",
  critic: "Critic review started",
};

const STAGE_COMPLETE_LABELS = {
  search: "Search Agent completed",
  reader: "Reader Agent completed",
  writer: "Report generation completed",
  critic: "Critic review completed",
};

function createInitialStages() {
  return {
    search: { status: "pending", duration: null },
    reader: { status: "pending", duration: null },
    writer: { status: "pending", duration: null },
    critic: { status: "pending", duration: null },
  };
}

function createInitialOutputs() {
  return {
    report: "",
    search: "",
    reader: "",
    critic: "",
  };
}

function createEmptySession() {
  return {
    id: null,
    topic: "",
    isRunning: false,
    stages: createInitialStages(),
    outputs: createInitialOutputs(),
    totalDuration: null,
    startedAt: null,
    error: "",
    stoppedByUser: false,
    activityLog: [],
    createdAt: null,
  };
}

function formatClockTime() {
  return new Date().toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function makeActivityEntry(message, kind = "info", duration = null) {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    message,
    kind,
    duration,
    timestamp: formatClockTime(),
  };
}

export default function App() {
  const [showLanding, setShowLanding] = useState(true);
  const [activeView, setActiveView] = useState("home");
  const [theme, setTheme] = useState(loadTheme);
  const [backendStatus, setBackendStatus] = useState("checking");
  const [topicInput, setTopicInput] = useState("");
  const [liveSession, setLiveSession] = useState(createEmptySession);
  const [viewingArchive, setViewingArchive] = useState(null);
  const [activeTab, setActiveTab] = useState("report");
  const [history, setHistory] = useState(loadHistory);
  const [historyQuery, setHistoryQuery] = useState("");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [sheet, setSheet] = useState({ type: null, payload: null });
  const [toast, setToast] = useState("");

  const abortControllerRef = useRef(null);
  const composerRef = useRef(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message) => {
    setToast(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast("");
    }, 2400);
  }, []);

  const verifyBackendHealth = useCallback((signal) => {
    setBackendStatus("checking");
    return checkHealth(signal)
      .then(() => {
        setBackendStatus("connected");
      })
      .catch((err) => {
        if (err.name !== "AbortError") {
          setBackendStatus("disconnected");
        }
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    verifyBackendHealth(controller.signal);

    return () => {
      controller.abort();
      abortControllerRef.current?.abort();
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [verifyBackendHealth]);

  useEffect(() => {
    applyTheme(theme);
    saveTheme(theme);

    if (theme !== "system" || !window.matchMedia) {
      return undefined;
    }

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme("system");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [theme]);

  useEffect(() => {
    if (!liveSession.isRunning || !liveSession.startedAt) {
      return undefined;
    }
    setElapsedSeconds(Math.floor((Date.now() - liveSession.startedAt) / 1000));
    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - liveSession.startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [liveSession.isRunning, liveSession.startedAt]);

  const resizeComposer = (el) => {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  };

  const closeSheet = useCallback(() => {
    setSheet({ type: null, payload: null });
  }, []);

  const startResearch = async (rawTopic) => {
    const trimmed = rawTopic.trim();
    if (!trimmed || liveSession.isRunning) {
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const startedAt = Date.now();
    const createdAt = new Date().toISOString();
    const sessionId = `res-${startedAt}`;

    const snapshot = {
      id: sessionId,
      topic: trimmed,
      stages: createInitialStages(),
      outputs: createInitialOutputs(),
      totalDuration: null,
      activityLog: [makeActivityEntry(`Research started: "${trimmed}"`, "info")],
      createdAt,
    };

    let writerStreamLogged = false;

    setViewingArchive(null);
    setActiveTab("report");
    setActiveView("research");
    setShowLanding(false);
    setElapsedSeconds(0);
    setLiveSession({
      ...snapshot,
      isRunning: true,
      startedAt,
      error: "",
      stoppedByUser: false,
    });

    const markRunningStageFailed = () => {
      for (const key of Object.keys(snapshot.stages)) {
        if (snapshot.stages[key].status === "running") {
          snapshot.stages[key] = { ...snapshot.stages[key], status: "failed" };
        }
      }
      setLiveSession((prev) => ({
        ...prev,
        stages: { ...snapshot.stages },
      }));
    };

    const handleEvent = (event) => {
      switch (event.type) {
        case "stage_start": {
          const { stage } = event;
          if (!stage || !snapshot.stages[stage]) return;
          snapshot.stages[stage] = { status: "running", duration: null };
          snapshot.activityLog = [
            ...snapshot.activityLog,
            makeActivityEntry(
              STAGE_START_LABELS[stage] || `${stage} started`,
              "running"
            ),
          ];
          setLiveSession((prev) => ({
            ...prev,
            stages: { ...snapshot.stages },
            activityLog: snapshot.activityLog,
          }));
          break;
        }
        case "report_chunk": {
          if (typeof event.content !== "string") return;
          snapshot.outputs.report += event.content;
          if (!writerStreamLogged) {
            writerStreamLogged = true;
            snapshot.activityLog = [
              ...snapshot.activityLog,
              makeActivityEntry("Streaming report output", "info"),
            ];
          }
          setLiveSession((prev) => ({
            ...prev,
            outputs: { ...snapshot.outputs },
            activityLog: snapshot.activityLog,
          }));
          break;
        }
        case "stage_complete": {
          const { stage, content, duration } = event;
          if (!stage || !snapshot.stages[stage]) return;
          const stageDuration = typeof duration === "number" ? duration : null;
          snapshot.stages[stage] = {
            status: "completed",
            duration: stageDuration,
          };
          if (typeof content === "string") {
            if (stage === "writer") {
              snapshot.outputs.report = content || snapshot.outputs.report;
            } else {
              snapshot.outputs[stage] = content;
            }
          }
          snapshot.activityLog = [
            ...snapshot.activityLog,
            makeActivityEntry(
              STAGE_COMPLETE_LABELS[stage] || `${stage} completed`,
              "success",
              stageDuration
            ),
          ];
          setLiveSession((prev) => ({
            ...prev,
            stages: { ...snapshot.stages },
            outputs: { ...snapshot.outputs },
            activityLog: snapshot.activityLog,
          }));
          break;
        }
        case "complete": {
          const total = typeof event.duration === "number" ? event.duration : null;
          snapshot.totalDuration = total;
          snapshot.activityLog = [
            ...snapshot.activityLog,
            makeActivityEntry("Research completed", "success", total),
          ];
          setLiveSession((prev) => ({
            ...prev,
            totalDuration: total,
            activityLog: snapshot.activityLog,
          }));

          const completedRecord = {
            id: snapshot.id,
            topic: snapshot.topic,
            report: snapshot.outputs.report,
            search: snapshot.outputs.search,
            reader: snapshot.outputs.reader,
            critic: snapshot.outputs.critic,
            stages: { ...snapshot.stages },
            duration: total,
            activityLog: snapshot.activityLog,
            createdAt: snapshot.createdAt,
          };
          setHistory((prev) => saveHistory([completedRecord, ...prev]));
          break;
        }
        case "error": {
          const message = event.message || "Research execution failed.";
          markRunningStageFailed();
          snapshot.activityLog = [
            ...snapshot.activityLog,
            makeActivityEntry(message, "error"),
          ];
          setLiveSession((prev) => ({
            ...prev,
            error: message,
            activityLog: snapshot.activityLog,
          }));
          break;
        }
        default:
          break;
      }
    };

    try {
      await streamResearch(trimmed, {
        signal: controller.signal,
        onEvent: handleEvent,
      });
      setBackendStatus("connected");
    } catch (err) {
      if (err.name === "AbortError") {
        snapshot.activityLog = [
          ...snapshot.activityLog,
          makeActivityEntry(
            "Stream stopped in browser (backend task may finish on server)",
            "error"
          ),
        ];
        setLiveSession((prev) => ({
          ...prev,
          stoppedByUser: true,
          activityLog: snapshot.activityLog,
        }));
        return;
      }
      const message = err.message || "Failed to connect to the research backend.";
      markRunningStageFailed();
      snapshot.activityLog = [
        ...snapshot.activityLog,
        makeActivityEntry(message, "error"),
      ];
      setLiveSession((prev) => ({
        ...prev,
        error: message,
        activityLog: snapshot.activityLog,
      }));
      if (err.message?.includes("Failed to fetch")) {
        setBackendStatus("disconnected");
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setLiveSession((prev) => ({
        ...prev,
        isRunning: false,
      }));
    }
  };

  const handleComposerSubmit = (event) => {
    event.preventDefault();
    startResearch(topicInput);
  };

  const handleComposerKeyDown = (event) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent?.isComposing) {
      return;
    }
    const isFinePointer = window.matchMedia?.("(pointer: fine)").matches;
    if (isFinePointer) {
      event.preventDefault();
      startResearch(topicInput);
    }
  };

  const handleStopStream = () => {
    abortControllerRef.current?.abort();
  };

  const handleSuggestionSelect = (suggestion) => {
    setTopicInput(suggestion);
    window.requestAnimationFrame(() => {
      if (composerRef.current) {
        composerRef.current.focus();
        resizeComposer(composerRef.current);
      }
    });
  };

  const displayedSession = viewingArchive
    ? {
        topic: viewingArchive.topic,
        isRunning: false,
        stages: viewingArchive.stages || createInitialStages(),
        outputs: {
          report: viewingArchive.report || "",
          search: viewingArchive.search || "",
          reader: viewingArchive.reader || "",
          critic: viewingArchive.critic || "",
        },
        totalDuration: viewingArchive.duration ?? null,
        error: "",
        stoppedByUser: false,
        activityLog: viewingArchive.activityLog || [],
        createdAt: viewingArchive.createdAt,
        isArchived: true,
      }
    : {
        ...liveSession,
        isArchived: false,
      };

  const handleCopyReport = async (text = displayedSession.outputs.report) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      showToast("Report copied to clipboard");
    } catch {
      showToast("Unable to copy report");
    }
  };

  const handleDownloadReport = (
    text = displayedSession.outputs.report,
    topic = displayedSession.topic
  ) => {
    if (!text) return;
    const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = slugifyFilename(topic);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast("Markdown report downloaded");
  };

  const handleShareReport = async () => {
    const report = displayedSession.outputs.report;
    if (!report) return;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: displayedSession.topic || "Research Report",
          text: report,
        });
        return;
      } catch (err) {
        if (err?.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(report);
      showToast("Sharing unavailable — report copied");
    } catch {
      showToast("Could not share report");
    }
  };

  const openArchiveSession = (item) => {
    setViewingArchive(item);
    setActiveTab("report");
    setActiveView("research");
  };

  const deleteHistoryItem = (id) => {
    setHistory((prev) => saveHistory(prev.filter((item) => item.id !== id)));
    if (viewingArchive?.id === id) {
      setViewingArchive(null);
    }
    closeSheet();
    showToast("Session removed");
  };

  const clearAllHistory = () => {
    setHistory(saveHistory([]));
    setViewingArchive(null);
    closeSheet();
    showToast("Research history cleared");
  };

  const filteredHistory = history.filter((item) => {
    if (!historyQuery.trim()) return true;
    return item.topic.toLowerCase().includes(historyQuery.trim().toLowerCase());
  });

  const runningStage = STAGES.find(
    (s) => displayedSession.stages[s.id]?.status === "running"
  );

  const hasResearchData = Boolean(
    displayedSession.topic ||
      displayedSession.outputs.report ||
      displayedSession.outputs.search ||
      displayedSession.outputs.reader ||
      displayedSession.outputs.critic ||
      displayedSession.activityLog.length > 0
  );

  const headings = extractHeadings(displayedSession.outputs.report);

  const renderConnectionPill = () => (
    <button
      type="button"
      className={`connection-pill status-${backendStatus}`}
      onClick={() => verifyBackendHealth()}
      title="Check backend connection"
    >
      <span className="status-dot" aria-hidden="true" />
      <span>
        {backendStatus === "connected"
          ? "Connected"
          : backendStatus === "disconnected"
            ? "Offline"
            : "Checking"}
      </span>
    </button>
  );

  if (showLanding) {
    return (
      <LandingPage
        topicInput={topicInput}
        onTopicChange={setTopicInput}
        onStartResearch={startResearch}
        isRunning={liveSession.isRunning}
        backendStatus={backendStatus}
        onLaunchWorkspace={() => {
          setActiveView("home");
          setShowLanding(false);
        }}
        onOpenActiveResearch={() => {
          setViewingArchive(null);
          setActiveView("research");
          setShowLanding(false);
        }}
        historyCount={history.length}
      />
    );
  }

  return (
    <div className="app-layout">
      <aside className="desktop-sidebar" aria-label="Primary navigation">
        <div className="sidebar-brand">
          <button
            type="button"
            className="brand-button brand-title"
            onClick={() => setShowLanding(true)}
            title="Return to landing overview"
          >
            Research Studio
          </button>
          {renderConnectionPill()}
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const isActive = activeView === id;
            const showLiveDot = id === "research" && liveSession.isRunning;
            return (
              <button
                key={id}
                type="button"
                className={`sidebar-nav-item ${isActive ? "active" : ""}`}
                onClick={() => setActiveView(id)}
                aria-current={isActive ? "page" : undefined}
              >
                <Icon size={19} />
                <span>{label}</span>
                {showLiveDot && <span className="nav-live-dot" aria-label="Running" />}
              </button>
            );
          })}
        </nav>

        {liveSession.isRunning && activeView !== "research" && (
          <button
            type="button"
            className="sidebar-live-banner"
            onClick={() => {
              setViewingArchive(null);
              setActiveView("research");
            }}
          >
            <span className="node-pulse" aria-hidden="true" />
            <span className="sidebar-live-text">
              <strong>Research running</strong>
              <span>{formatElapsed(elapsedSeconds)}</span>
            </span>
          </button>
        )}
      </aside>

      <div className="app-main-column">
        {activeView === "home" && (
          <main className="view-container home-view">
            <header className="mobile-top-bar">
              <button
                type="button"
                className="brand-button mobile-brand"
                onClick={() => setShowLanding(true)}
                title="Return to landing overview"
              >
                Research Studio
              </button>
              {renderConnectionPill()}
            </header>

            <div className="home-body">
              <div className="home-hero">
                <h1 className="editorial-heading">Explore a topic in depth.</h1>
                <p className="home-subtitle">
                  Four coordinated agents search the web, read primary pages,
                  synthesize findings, and review the report.
                </p>
              </div>

              {liveSession.isRunning && (
                <button
                  type="button"
                  className="active-run-callout"
                  onClick={() => {
                    setViewingArchive(null);
                    setActiveView("research");
                  }}
                >
                  <span className="node-pulse" aria-hidden="true" />
                  <span className="active-run-copy">
                    <strong>Research in progress</strong>
                    <span>{liveSession.topic}</span>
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
                      onClick={() => handleSuggestionSelect(item)}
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
                      onClick={() => setActiveView("history")}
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
                        onClick={() => openArchiveSession(item)}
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

            <form className="composer-dock" onSubmit={handleComposerSubmit}>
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
                  onChange={(e) => {
                    setTopicInput(e.target.value);
                    resizeComposer(e.target);
                  }}
                  onKeyDown={handleComposerKeyDown}
                  disabled={liveSession.isRunning}
                />
                <button
                  type="submit"
                  className="composer-submit"
                  disabled={liveSession.isRunning || !topicInput.trim()}
                  aria-label={
                    liveSession.isRunning ? "Research running" : "Start research"
                  }
                >
                  {liveSession.isRunning ? (
                    <span className="spinner-ring" aria-hidden="true" />
                  ) : (
                    <SendIcon />
                  )}
                </button>
              </div>
              <p className="composer-hint">
                {liveSession.isRunning
                  ? "A research session is currently running."
                  : "Press Enter to start on desktop, or tap send."}
              </p>
            </form>
          </main>
        )}

        {activeView === "research" && (
          <main className="view-container research-view">
            {!hasResearchData ? (
              <div className="research-empty-shell">
                <header className="mobile-top-bar">
                  <span className="mobile-brand">Research</span>
                  {renderConnectionPill()}
                </header>
                <div className="empty-panel">
                  <h1 className="editorial-subheading">No active research</h1>
                  <p className="empty-description">
                    Start a new investigation from Home or open a completed
                    report from History.
                  </p>
                  <button
                    type="button"
                    className="primary-button"
                    onClick={() => setActiveView("home")}
                  >
                    Go to Home
                  </button>
                </div>
              </div>
            ) : (
              <>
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
                              {runningStage
                                ? `${runningStage.label}`
                                : "Starting pipeline"}
                            </span>
                          </span>
                        ) : displayedSession.error ? (
                          <span className="status-badge badge-error">
                            Attention needed
                          </span>
                        ) : displayedSession.stoppedByUser ? (
                          <span className="status-badge badge-muted">
                            Stream stopped
                          </span>
                        ) : (
                          <span className="status-badge badge-done">
                            Completed
                          </span>
                        )}

                        <span className="header-timer">
                          {displayedSession.isRunning
                            ? formatElapsed(elapsedSeconds)
                            : displayedSession.totalDuration !== null
                              ? formatDuration(displayedSession.totalDuration)
                              : ""}
                        </span>
                      </div>
                      <h1 className="research-topic-title">
                        {displayedSession.topic}
                      </h1>
                    </div>

                    <div className="research-header-actions">
                      {displayedSession.isArchived && liveSession.isRunning && (
                        <button
                          type="button"
                          className="secondary-button compact-btn"
                          onClick={() => setViewingArchive(null)}
                        >
                          Back to live
                        </button>
                      )}
                      {!displayedSession.isArchived && displayedSession.isRunning && (
                        <button
                          type="button"
                          className="secondary-button compact-btn"
                          onClick={handleStopStream}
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
                          onClick={() => setActiveView("home")}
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
                        onClick={() => setActiveTab(tab.id)}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </header>

                {displayedSession.error && !displayedSession.isArchived && (
                  <div className="error-callout" role="alert">
                    <div className="error-callout-body">
                      <AlertIcon />
                      <span>{displayedSession.error}</span>
                    </div>
                    {!liveSession.isRunning && (
                      <button
                        type="button"
                        className="secondary-button compact-btn"
                        onClick={() => startResearch(displayedSession.topic)}
                      >
                        Retry
                      </button>
                    )}
                  </div>
                )}

                {displayedSession.stoppedByUser && !displayedSession.isArchived && (
                  <div className="info-callout">
                    Stream listening stopped in browser. Any backend stage already
                    started may finish on the server.
                  </div>
                )}

                <div className="research-workspace-grid">
                  <div className="research-primary-pane" role="tabpanel">
                    {activeTab === "report" && (
                      <ReportView
                        report={displayedSession.outputs.report}
                        isRunning={displayedSession.isRunning}
                        isStreamingWriter={
                          !displayedSession.isArchived &&
                          displayedSession.isRunning &&
                          displayedSession.stages.writer?.status === "running"
                        }
                        onCopy={() => handleCopyReport()}
                        onDownload={() => handleDownloadReport()}
                        onShare={handleShareReport}
                        onOpenToc={() =>
                          setSheet({ type: "toc", payload: headings })
                        }
                      />
                    )}

                    {activeTab === "sources" && (
                      <SourcesView
                        searchText={displayedSession.outputs.search}
                        readerText={displayedSession.outputs.reader}
                        isRunning={displayedSession.isRunning}
                        onSelectSource={(source) =>
                          setSheet({ type: "source", payload: source })
                        }
                      />
                    )}

                    {activeTab === "activity" && (
                      <ActivityView
                        activityLog={displayedSession.activityLog}
                        isRunning={displayedSession.isRunning}
                      />
                    )}

                    {activeTab === "review" && (
                      <ReviewView
                        criticText={displayedSession.outputs.critic}
                        isRunning={displayedSession.isRunning}
                      />
                    )}
                  </div>

                  <aside className="research-secondary-pane">
                    <AgentTimeline
                      stages={displayedSession.stages}
                      outputs={displayedSession.outputs}
                      isRunning={displayedSession.isRunning}
                      totalDuration={displayedSession.totalDuration}
                      elapsedSeconds={elapsedSeconds}
                      onInspectStage={(stageId) =>
                        setSheet({ type: "stage", payload: stageId })
                      }
                    />
                  </aside>
                </div>
              </>
            )}
          </main>
        )}

        {activeView === "history" && (
          <main className="view-container page-view">
            <header className="page-header">
              <div>
                <h1 className="editorial-subheading">History</h1>
                <p className="page-subtitle">
                  Saved locally in this browser ({history.length})
                </p>
              </div>
              {history.length > 0 && (
                <button
                  type="button"
                  className="text-button danger-text"
                  onClick={() =>
                    setSheet({ type: "confirmClearHistory", payload: null })
                  }
                >
                  Clear all
                </button>
              )}
            </header>

            {history.length > 0 && (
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
                  onChange={(e) => setHistoryQuery(e.target.value)}
                />
              </div>
            )}

            {history.length === 0 ? (
              <div className="empty-panel">
                <p className="empty-title">No saved sessions yet</p>
                <p className="empty-description">
                  Completed research sessions are stored automatically in your
                  browser so you can reopen them offline.
                </p>
              </div>
            ) : filteredHistory.length === 0 ? (
              <div className="empty-panel">
                <p className="empty-title">No matching sessions</p>
                <p className="empty-description">
                  Try a different search keyword.
                </p>
              </div>
            ) : (
              <div className="history-list" role="list">
                {filteredHistory.map((item) => (
                  <div key={item.id} className="history-row" role="listitem">
                    <button
                      type="button"
                      className="history-row-main"
                      onClick={() => openArchiveSession(item)}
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
                      onClick={() => setSheet({ type: "historyItem", payload: item })}
                    >
                      <MoreIcon />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </main>
        )}

        {activeView === "settings" && (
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
                      onClick={() => setTheme(option)}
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
                  onClick={() => verifyBackendHealth()}
                >
                  <RefreshIcon />
                  <span>Check</span>
                </button>
              </div>

              <div className="settings-row">
                <div className="settings-info">
                  <span className="settings-label">Saved research history</span>
                  <span className="settings-desc">
                    {history.length} saved{" "}
                    {history.length === 1 ? "session" : "sessions"} stored in
                    localStorage
                  </span>
                </div>
                <button
                  type="button"
                  className="secondary-button compact-btn danger-text"
                  disabled={history.length === 0}
                  onClick={() =>
                    setSheet({ type: "confirmClearHistory", payload: null })
                  }
                >
                  <TrashIcon />
                  <span>Clear</span>
                </button>
              </div>
            </section>

            <section className="settings-about">
              <h2 className="section-label">About Research Studio</h2>
              <p className="settings-desc">
                Research Studio connects a React notebook interface to a
                four-stage FastAPI + LangChain pipeline (Search Agent, Reader
                Agent, Writer, and Critic) via Server-Sent Events.
              </p>
            </section>
          </main>
        )}
      </div>

      <nav className="mobile-bottom-nav" aria-label="Primary navigation">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeView === id;
          const showLiveDot = id === "research" && liveSession.isRunning;
          return (
            <button
              key={id}
              type="button"
              className={`bottom-nav-item ${isActive ? "active" : ""}`}
              onClick={() => setActiveView(id)}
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

      <BottomSheet
        isOpen={sheet.type === "stage"}
        onClose={closeSheet}
        title={
          (sheet.type === "stage" &&
            STAGES.find((s) => s.id === sheet.payload)?.detailTitle) ||
          "Stage Output"
        }
      >
        {sheet.type === "stage" && sheet.payload && (
          <div className="sheet-detail-stack">
            <p className="sheet-meta-line">
              Status: {displayedSession.stages[sheet.payload]?.status || "pending"}
              {typeof displayedSession.stages[sheet.payload]?.duration === "number"
                ? ` · ${formatDuration(displayedSession.stages[sheet.payload].duration)}`
                : ""}
            </p>
            <div className="sheet-stage-output">
              {sheet.payload === "writer"
                ? displayedSession.outputs.report || "No output yet."
                : displayedSession.outputs[sheet.payload] || "No output yet."}
            </div>
          </div>
        )}
      </BottomSheet>

      <BottomSheet
        isOpen={sheet.type === "source"}
        onClose={closeSheet}
        title="Source Details"
      >
        {sheet.type === "source" && <SourceDetailsSheetBody source={sheet.payload} />}
      </BottomSheet>

      <BottomSheet
        isOpen={sheet.type === "toc"}
        onClose={closeSheet}
        title="Table of Contents"
      >
        {sheet.type === "toc" && Array.isArray(sheet.payload) && (
          <nav className="toc-list" aria-label="Report table of contents">
            {sheet.payload.map((heading) => (
              <button
                key={heading.id}
                type="button"
                className={`toc-item toc-level-${heading.level}`}
                onClick={() => {
                  closeSheet();
                  window.setTimeout(() => {
                    const target = document.getElementById(heading.id);
                    target?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }, 40);
                }}
              >
                {heading.text}
              </button>
            ))}
          </nav>
        )}
      </BottomSheet>

      <BottomSheet
        isOpen={sheet.type === "historyItem"}
        onClose={closeSheet}
        title="Saved Session"
      >
        {sheet.type === "historyItem" && sheet.payload && (
          <div className="sheet-action-list">
            <p className="sheet-detail-title">{sheet.payload.topic}</p>
            <p className="sheet-meta-line">
              {formatDateTime(sheet.payload.createdAt)}
              {typeof sheet.payload.duration === "number"
                ? ` · ${formatDuration(sheet.payload.duration)}`
                : ""}
            </p>
            <button
              type="button"
              className="primary-button sheet-full-btn"
              onClick={() => {
                openArchiveSession(sheet.payload);
                closeSheet();
              }}
            >
              Open archived report
            </button>
            {sheet.payload.report && (
              <button
                type="button"
                className="secondary-button sheet-full-btn"
                onClick={() => {
                  handleCopyReport(sheet.payload.report);
                  closeSheet();
                }}
              >
                Copy report Markdown
              </button>
            )}
            <button
              type="button"
              className="secondary-button sheet-full-btn danger-text"
              onClick={() => deleteHistoryItem(sheet.payload.id)}
            >
              Delete session
            </button>
          </div>
        )}
      </BottomSheet>

      <BottomSheet
        isOpen={sheet.type === "confirmClearHistory"}
        onClose={closeSheet}
        title="Clear Research History"
      >
        <div className="sheet-action-list">
          <p className="sheet-confirm-text">
            Remove all {history.length} saved research sessions from this
            browser? This cannot be undone.
          </p>
          <button
            type="button"
            className="danger-button sheet-full-btn"
            onClick={clearAllHistory}
          >
            Clear all history
          </button>
          <button
            type="button"
            className="secondary-button sheet-full-btn"
            onClick={closeSheet}
          >
            Cancel
          </button>
        </div>
      </BottomSheet>

      {toast && (
        <div className="toast-banner" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
