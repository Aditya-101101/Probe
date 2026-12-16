import { AlertIcon } from "../components/Icons.jsx";
import ConnectionPill from "../components/layout/ConnectionPill.jsx";
import ActivityView from "../components/research/ActivityView.jsx";
import AgentTimeline from "../components/research/AgentTimeline.jsx";
import ReportView from "../components/research/ReportView.jsx";
import ResearchHeader from "../components/research/ResearchHeader.jsx";
import ReviewView from "../components/research/ReviewView.jsx";
import SourcesView from "../components/research/SourcesView.jsx";

export default function ResearchPage({
  displayedSession,
  hasResearchData,
  runningStage,
  elapsedSeconds,
  liveIsRunning,
  activeTab,
  headings,
  backendStatus,
  onCheckHealth,
  onSelectTab,
  onBackToLive,
  onStopStream,
  onGoHome,
  onRetry,
  onCopyReport,
  onDownloadReport,
  onShareReport,
  onOpenSheet,
}) {
  return (
    <main className="view-container research-view">
      {!hasResearchData ? (
        <div className="research-empty-shell">
          <header className="mobile-top-bar">
            <span className="mobile-brand">Research</span>
            <ConnectionPill backendStatus={backendStatus} onCheck={onCheckHealth} />
          </header>
          <div className="empty-panel">
            <h1 className="editorial-subheading">No active research</h1>
            <p className="empty-description">
              Start a new investigation from Home or open a completed report
              from History.
            </p>
            <button
              type="button"
              className="primary-button"
              onClick={onGoHome}
            >
              Go to Home
            </button>
          </div>
        </div>
      ) : (
        <>
          <ResearchHeader
            displayedSession={displayedSession}
            runningStage={runningStage}
            elapsedSeconds={elapsedSeconds}
            liveIsRunning={liveIsRunning}
            activeTab={activeTab}
            onSelectTab={onSelectTab}
            onBackToLive={onBackToLive}
            onStopStream={onStopStream}
            onNewTopic={onGoHome}
          />

          {displayedSession.error && !displayedSession.isArchived && (
            <div className="error-callout" role="alert">
              <div className="error-callout-body">
                <AlertIcon />
                <span>{displayedSession.error}</span>
              </div>
              {!liveIsRunning && (
                <button
                  type="button"
                  className="secondary-button compact-btn"
                  onClick={() => onRetry(displayedSession.topic)}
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
                  onCopy={() => onCopyReport()}
                  onDownload={() => onDownloadReport()}
                  onShare={onShareReport}
                  onOpenToc={() => onOpenSheet({ type: "toc", payload: headings })}
                />
              )}

              {activeTab === "sources" && (
                <SourcesView
                  searchText={displayedSession.outputs.search}
                  readerText={displayedSession.outputs.reader}
                  isRunning={displayedSession.isRunning}
                  onSelectSource={(source) =>
                    onOpenSheet({ type: "source", payload: source })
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
                  onOpenSheet({ type: "stage", payload: stageId })
                }
              />
            </aside>
          </div>
        </>
      )}
    </main>
  );
}
