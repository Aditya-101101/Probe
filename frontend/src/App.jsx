import { useCallback, useState } from "react";
import LandingPage from "./landing/LandingPage.jsx";
import "./LandingPage.css";
import AppSheets from "./components/AppSheets.jsx";
import MobileNav from "./components/layout/MobileNav.jsx";
import Sidebar from "./components/layout/Sidebar.jsx";
import { STAGES } from "./constants.js";
import { useBackendHealth } from "./hooks/useBackendHealth.js";
import { useElapsedSeconds } from "./hooks/useElapsedSeconds.js";
import { useHistory } from "./hooks/useHistory.js";
import { useReportActions } from "./hooks/useReportActions.js";
import { useResearchSession } from "./hooks/useResearchSession.js";
import { useTheme } from "./hooks/useTheme.js";
import { useToast } from "./hooks/useToast.js";
import HistoryPage from "./pages/HistoryPage.jsx";
import HomePage from "./pages/HomePage.jsx";
import ResearchPage from "./pages/ResearchPage.jsx";
import SettingsPage from "./pages/SettingsPage.jsx";
import { toDisplayedSession } from "./research/session.js";
import { extractHeadings } from "./utils/markdown.js";

export default function App() {
  const [showLanding, setShowLanding] = useState(true);
  const [activeView, setActiveView] = useState("home");
  const [topicInput, setTopicInput] = useState("");
  const [viewingArchive, setViewingArchive] = useState(null);
  const [activeTab, setActiveTab] = useState("report");
  const [historyQuery, setHistoryQuery] = useState("");
  const [sheet, setSheet] = useState({ type: null, payload: null });

  const { theme, setTheme } = useTheme();
  const { backendStatus, setBackendStatus, verify: verifyBackendHealth } =
    useBackendHealth();
  const { toast, showToast } = useToast();
  const {
    history,
    filtered: filteredHistory,
    add: addHistoryItem,
    remove: removeHistoryItem,
    clear: clearHistory,
  } = useHistory(historyQuery);

  const handleResearchStart = useCallback(() => {
    setViewingArchive(null);
    setActiveTab("report");
    setActiveView("research");
    setShowLanding(false);
  }, []);

  const {
    liveSession,
    start: startResearch,
    stop: handleStopStream,
  } = useResearchSession({
    onStart: handleResearchStart,
    onComplete: addHistoryItem,
    onBackendStatus: setBackendStatus,
  });

  const elapsedSeconds = useElapsedSeconds(
    liveSession.isRunning,
    liveSession.startedAt
  );

  const { copyReport, downloadReport, shareReport } = useReportActions(showToast);

  const closeSheet = useCallback(() => {
    setSheet({ type: null, payload: null });
  }, []);

  const displayedSession = toDisplayedSession(liveSession, viewingArchive);

  const handleCopyReport = (text = displayedSession.outputs.report) =>
    copyReport(text);

  const handleDownloadReport = (
    text = displayedSession.outputs.report,
    topic = displayedSession.topic
  ) => downloadReport(text, topic);

  const handleShareReport = () =>
    shareReport(displayedSession.outputs.report, displayedSession.topic);

  const openArchiveSession = (item) => {
    setViewingArchive(item);
    setActiveTab("report");
    setActiveView("research");
  };

  const deleteHistoryItem = (id) => {
    removeHistoryItem(id);
    if (viewingArchive?.id === id) {
      setViewingArchive(null);
    }
    closeSheet();
    showToast("Session removed");
  };

  const clearAllHistory = () => {
    clearHistory();
    setViewingArchive(null);
    closeSheet();
    showToast("Research history cleared");
  };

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
      <Sidebar
        activeView={activeView}
        isRunning={liveSession.isRunning}
        elapsedSeconds={elapsedSeconds}
        backendStatus={backendStatus}
        onShowLanding={() => setShowLanding(true)}
        onSelectView={setActiveView}
        onOpenLiveResearch={() => {
          setViewingArchive(null);
          setActiveView("research");
        }}
        onCheckHealth={verifyBackendHealth}
      />

      <div className="app-main-column">
        {activeView === "home" && (
          <HomePage
            topicInput={topicInput}
            onTopicChange={setTopicInput}
            onStartResearch={startResearch}
            isRunning={liveSession.isRunning}
            liveTopic={liveSession.topic}
            elapsedSeconds={elapsedSeconds}
            history={history}
            backendStatus={backendStatus}
            onCheckHealth={verifyBackendHealth}
            onShowLanding={() => setShowLanding(true)}
            onOpenLiveResearch={() => {
              setViewingArchive(null);
              setActiveView("research");
            }}
            onOpenHistory={() => setActiveView("history")}
            onOpenArchive={openArchiveSession}
          />
        )}

        {activeView === "research" && (
          <ResearchPage
            displayedSession={displayedSession}
            hasResearchData={hasResearchData}
            runningStage={runningStage}
            elapsedSeconds={elapsedSeconds}
            liveIsRunning={liveSession.isRunning}
            activeTab={activeTab}
            headings={headings}
            backendStatus={backendStatus}
            onCheckHealth={verifyBackendHealth}
            onSelectTab={setActiveTab}
            onBackToLive={() => setViewingArchive(null)}
            onStopStream={handleStopStream}
            onGoHome={() => setActiveView("home")}
            onRetry={startResearch}
            onCopyReport={handleCopyReport}
            onDownloadReport={handleDownloadReport}
            onShareReport={handleShareReport}
            onOpenSheet={setSheet}
          />
        )}

        {activeView === "history" && (
          <HistoryPage
            historyCount={history.length}
            filteredHistory={filteredHistory}
            historyQuery={historyQuery}
            onQueryChange={setHistoryQuery}
            onOpenArchive={openArchiveSession}
            onOpenItemActions={(item) =>
              setSheet({ type: "historyItem", payload: item })
            }
            onRequestClearAll={() =>
              setSheet({ type: "confirmClearHistory", payload: null })
            }
          />
        )}

        {activeView === "settings" && (
          <SettingsPage
            theme={theme}
            onThemeChange={setTheme}
            backendStatus={backendStatus}
            onCheckHealth={verifyBackendHealth}
            historyCount={history.length}
            onRequestClearHistory={() =>
              setSheet({ type: "confirmClearHistory", payload: null })
            }
          />
        )}
      </div>

      <MobileNav
        activeView={activeView}
        isRunning={liveSession.isRunning}
        onSelectView={setActiveView}
      />

      <AppSheets
        sheet={sheet}
        onClose={closeSheet}
        displayedSession={displayedSession}
        historyCount={history.length}
        onOpenArchive={openArchiveSession}
        onCopyReport={handleCopyReport}
        onDeleteHistoryItem={deleteHistoryItem}
        onClearAllHistory={clearAllHistory}
      />

      {toast && (
        <div className="toast-banner" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
