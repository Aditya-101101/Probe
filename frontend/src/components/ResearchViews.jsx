import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  extractHeadings,
  extractSources,
  formatDuration,
  formatElapsed,
  parseCriticFeedback,
  slugifyHeading,
} from "../utils.js";
import {
  AlertIcon,
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  DownloadIcon,
  ExternalLinkIcon,
  ListIcon,
  ShareIcon,
} from "./Icons.jsx";

export const STAGES = [
  { id: "search", label: "Search Agent", detailTitle: "Search Agent Output" },
  { id: "reader", label: "Reader Agent", detailTitle: "Reader Agent Output" },
  { id: "writer", label: "Writer", detailTitle: "Writer Output" },
  { id: "critic", label: "Critic", detailTitle: "Critic Output" },
];

function getNodeText(node) {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(getNodeText).join("");
  }
  if (node && typeof node === "object" && node.props?.children !== undefined) {
    return getNodeText(node.props.children);
  }
  return "";
}

function getStageOutput(stageId, outputs) {
  if (stageId === "writer") return outputs.report || "";
  return outputs[stageId] || "";
}

function getStageStatusText(stageId, status, outputs) {
  if (status === "pending") return "Waiting";
  if (status === "failed") return "Failed";
  if (status === "running") {
    if (stageId === "search") return "Searching web sources...";
    if (stageId === "reader") return "Reading selected source...";
    if (stageId === "writer") {
      return outputs.report ? "Streaming report..." : "Writing report...";
    }
    if (stageId === "critic") return "Evaluating report...";
    return "Running...";
  }
  return "Completed";
}

export function AgentTimeline({
  stages,
  outputs,
  isRunning,
  totalDuration,
  elapsedSeconds,
  onInspectStage,
}) {
  const [manualStagePrefs, setManualStagePrefs] = useState({});
  const [userCollapsedTimeline, setUserCollapsedTimeline] = useState(null);

  const hasReport = Boolean(outputs.report);
  const completedCount = STAGES.filter(
    (stage) => stages[stage.id]?.status === "completed"
  ).length;
  const runningStage = STAGES.find((stage) => stages[stage.id]?.status === "running");

  const isTimelineCollapsed =
    userCollapsedTimeline !== null ? userCollapsedTimeline : hasReport && !isRunning;

  const toggleTimeline = () => {
    setUserCollapsedTimeline(!isTimelineCollapsed);
  };

  const toggleStage = (stageId) => {
    const currentlyExpanded =
      manualStagePrefs[stageId] !== undefined
        ? manualStagePrefs[stageId]
        : stages[stageId]?.status === "running";
    setManualStagePrefs((prev) => ({
      ...prev,
      [stageId]: !currentlyExpanded,
    }));
  };

  const summaryStatus = runningStage
    ? `${runningStage.label} running`
    : completedCount === STAGES.length
      ? "All 4 stages completed"
      : `${completedCount} of ${STAGES.length} stages completed`;

  const durationText =
    totalDuration !== null
      ? formatDuration(totalDuration)
      : isRunning
        ? formatElapsed(elapsedSeconds)
        : null;

  return (
    <section className="timeline-section" aria-label="Research pipeline">
      <div className="timeline-header">
        <div className="timeline-summary-text">
          <span className="timeline-heading">Pipeline</span>
          <span className="timeline-meta">
            {summaryStatus}
            {durationText ? ` · ${durationText}` : ""}
          </span>
        </div>
        <button
          type="button"
          className="text-button"
          onClick={toggleTimeline}
          aria-expanded={!isTimelineCollapsed}
        >
          <span>{isTimelineCollapsed ? "Show" : "Hide"}</span>
          <ChevronDownIcon />
        </button>
      </div>

      {!isTimelineCollapsed && (
        <ol className="timeline-list">
          {STAGES.map((stage, index) => {
            const info = stages[stage.id] || { status: "pending", duration: null };
            const output = getStageOutput(stage.id, outputs);
            const isExpanded =
              manualStagePrefs[stage.id] !== undefined
                ? manualStagePrefs[stage.id]
                : info.status === "running";
            const isLast = index === STAGES.length - 1;

            return (
              <li
                key={stage.id}
                className={`timeline-item stage-${info.status} ${isLast ? "is-last" : ""}`}
              >
                <div className="timeline-rail" aria-hidden="true">
                  <span className="timeline-node">
                    {info.status === "completed" ? (
                      <CheckIcon size={12} />
                    ) : info.status === "failed" ? (
                      <AlertIcon size={12} />
                    ) : info.status === "running" ? (
                      <span className="node-pulse" />
                    ) : (
                      <span className="node-dot" />
                    )}
                  </span>
                  {!isLast && <span className="timeline-line" />}
                </div>

                <div className="timeline-content">
                  <button
                    type="button"
                    className="timeline-row-button"
                    onClick={() => toggleStage(stage.id)}
                    aria-expanded={isExpanded}
                  >
                    <span className="timeline-stage-main">
                      <span className="timeline-stage-name">{stage.label}</span>
                      <span className="timeline-stage-status">
                        {getStageStatusText(stage.id, info.status, outputs)}
                      </span>
                    </span>
                    <span className="timeline-stage-right">
                      {info.duration !== null && (
                        <span className="stage-duration-pill">
                          {formatDuration(info.duration)}
                        </span>
                      )}
                      <span className={`chevron-wrap ${isExpanded ? "open" : ""}`}>
                        <ChevronDownIcon size={16} />
                      </span>
                    </span>
                  </button>

                  {isExpanded && (
                    <div className="timeline-detail">
                      {output ? (
                        <>
                          <p className="timeline-preview">
                            {stage.id === "writer"
                              ? `${output.slice(0, 180)}${output.length > 180 ? "..." : ""}`
                              : output.slice(0, 200) +
                                (output.length > 200 ? "..." : "")}
                          </p>
                          <button
                            type="button"
                            className="inline-action-link"
                            onClick={() => onInspectStage(stage.id)}
                          >
                            View full output
                          </button>
                        </>
                      ) : (
                        <p className="timeline-empty">
                          {getStageStatusText(stage.id, info.status, outputs)}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

export function ReportView({
  report,
  isRunning,
  isStreamingWriter,
  onCopy,
  onDownload,
  onShare,
  onOpenToc,
}) {
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const headings = extractHeadings(report);

  useEffect(() => {
    if (!isStreamingWriter || !report) {
      setShowJumpToLatest(false);
      return undefined;
    }

    const checkScroll = () => {
      const distanceFromBottom =
        document.documentElement.scrollHeight -
        (window.scrollY + window.innerHeight);
      setShowJumpToLatest(distanceFromBottom > 180);
    };

    checkScroll();
    window.addEventListener("scroll", checkScroll, { passive: true });
    return () => window.removeEventListener("scroll", checkScroll);
  }, [isStreamingWriter, report]);

  const jumpToLatest = () => {
    window.scrollTo({
      top: document.documentElement.scrollHeight,
      behavior: "smooth",
    });
  };

  if (!report) {
    return (
      <div className="empty-panel">
        <p className="empty-title">
          {isRunning ? "Preparing research report" : "No report generated yet"}
        </p>
        <p className="empty-description">
          {isRunning
            ? "The writer stage streams the report here as soon as search and reading finish."
            : "Start a research topic from Home or reopen a saved session from History."}
        </p>
      </div>
    );
  }

  const slugCounts = {};
  const createHeading = (Tag) =>
    function Heading({ node, children, ...props }) {
      const text = getNodeText(children).trim();
      const baseSlug = slugifyHeading(text);
      const seen = slugCounts[baseSlug] || 0;
      slugCounts[baseSlug] = seen + 1;
      const id = seen === 0 ? baseSlug : `${baseSlug}-${seen + 1}`;
      return (
        <Tag id={id} {...props}>
          {children}
        </Tag>
      );
    };

  return (
    <div className="report-wrapper">
      <div className="report-actions" role="toolbar" aria-label="Report actions">
        <button
          type="button"
          className="action-chip"
          onClick={onOpenToc}
          disabled={headings.length === 0}
        >
          <ListIcon />
          <span>Contents</span>
        </button>
        <button type="button" className="action-chip" onClick={onCopy}>
          <CopyIcon />
          <span>Copy</span>
        </button>
        <button type="button" className="action-chip" onClick={onDownload}>
          <DownloadIcon />
          <span>Markdown</span>
        </button>
        <button type="button" className="action-chip" onClick={onShare}>
          <ShareIcon />
          <span>Share</span>
        </button>
      </div>

      <article className="report-document">
        <div className="markdown-body">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              h1: createHeading("h1"),
              h2: createHeading("h2"),
              h3: createHeading("h3"),
              a: ({ node, ...props }) => (
                <a {...props} target="_blank" rel="noopener noreferrer" />
              ),
              table: ({ node, ...props }) => (
                <div className="table-wrap">
                  <table {...props} />
                </div>
              ),
            }}
          >
            {report}
          </ReactMarkdown>
        </div>
        {isStreamingWriter && (
          <div className="streaming-indicator" aria-live="polite">
            <span className="node-pulse" aria-hidden="true" />
            <span>Writing report...</span>
          </div>
        )}
      </article>

      {showJumpToLatest && (
        <button
          type="button"
          className="jump-latest-button"
          onClick={jumpToLatest}
        >
          Jump to latest
        </button>
      )}
    </div>
  );
}

export function SourcesView({ searchText, readerText, isRunning, onSelectSource }) {
  const [showRaw, setShowRaw] = useState(false);
  const sources = extractSources(searchText, readerText);

  if (!searchText && !readerText) {
    return (
      <div className="empty-panel">
        <p className="empty-title">
          {isRunning ? "Gathering sources" : "No sources gathered yet"}
        </p>
        <p className="empty-description">
          {isRunning
            ? "Web search and scraped source summaries will appear here once those stages complete."
            : "Source URLs and summaries from Search and Reader agents appear here."}
        </p>
      </div>
    );
  }

  return (
    <div className="sources-wrapper">
      {sources.length > 0 ? (
        <div className="sources-list" role="list">
          {sources.map((source) => (
            <button
              key={source.url}
              type="button"
              role="listitem"
              className="source-row"
              onClick={() => onSelectSource(source)}
            >
              <div className="source-row-top">
                <span className="source-domain">{source.domain || "Web source"}</span>
                {source.scraped && <span className="scraped-badge">Scraped</span>}
              </div>
              <div className="source-title">
                {source.title || source.url}
              </div>
              {source.snippet && (
                <p className="source-snippet">{source.snippet}</p>
              )}
              <span className="source-url-preview">{source.url}</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="muted-note">
          No individual URLs could be parsed cleanly from the agent output. Inspect the full search output below.
        </p>
      )}

      <div className="raw-sources-block">
        <button
          type="button"
          className="text-button"
          onClick={() => setShowRaw((prev) => !prev)}
          aria-expanded={showRaw}
        >
          <span>{showRaw ? "Hide raw agent notes" : "View raw search & reader notes"}</span>
          <ChevronDownIcon />
        </button>
        {showRaw && (
          <div className="raw-notes-content">
            {searchText && (
              <section className="raw-note-section">
                <h3>Search Agent</h3>
                <div className="markdown-body">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      a: ({ node, ...props }) => (
                        <a {...props} target="_blank" rel="noopener noreferrer" />
                      ),
                    }}
                  >
                    {searchText}
                  </ReactMarkdown>
                </div>
              </section>
            )}
            {readerText && (
              <section className="raw-note-section">
                <h3>Reader Agent</h3>
                <div className="markdown-body">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      a: ({ node, ...props }) => (
                        <a {...props} target="_blank" rel="noopener noreferrer" />
                      ),
                    }}
                  >
                    {readerText}
                  </ReactMarkdown>
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function ActivityView({ activityLog, isRunning }) {
  if (!activityLog || activityLog.length === 0) {
    return (
      <div className="empty-panel">
        <p className="empty-title">
          {isRunning ? "Listening for backend events" : "No activity recorded"}
        </p>
        <p className="empty-description">
          Real-time pipeline events and stage durations appear here chronologically.
        </p>
      </div>
    );
  }

  return (
    <ol className="activity-feed">
      {activityLog.map((entry) => (
        <li key={entry.id} className={`activity-item activity-${entry.kind || "info"}`}>
          <span className="activity-marker" aria-hidden="true" />
          <div className="activity-body">
            <div className="activity-message">{entry.message}</div>
            <div className="activity-meta">
              {entry.timestamp && <span>{entry.timestamp}</span>}
              {typeof entry.duration === "number" && (
                <span> · {formatDuration(entry.duration)}</span>
              )}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function ReviewView({ criticText, isRunning }) {
  const [showRaw, setShowRaw] = useState(false);

  if (!criticText) {
    return (
      <div className="empty-panel">
        <p className="empty-title">
          {isRunning ? "Awaiting critic review" : "No critic review yet"}
        </p>
        <p className="empty-description">
          {isRunning
            ? "Once the report finishes streaming, the Critic evaluates its clarity, depth, and sourcing."
            : "The Critic's structured review appears here after a report is completed."}
        </p>
      </div>
    );
  }

  const parsed = parseCriticFeedback(criticText);

  if (!parsed) {
    return (
      <div className="review-document">
        <div className="markdown-body">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{criticText}</ReactMarkdown>
        </div>
      </div>
    );
  }

  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const ratio = parsed.score !== null ? parsed.score / 10 : 0;
  const strokeDashoffset = circumference * (1 - ratio);

  return (
    <div className="review-wrapper">
      {parsed.score !== null && (
        <div className="score-banner">
          <div className="score-ring-wrap" aria-label={`Critic score ${parsed.score} out of 10`}>
            <svg width="84" height="84" viewBox="0 0 84 84" className="score-ring">
              <circle
                cx="42"
                cy="42"
                r={radius}
                className="score-ring-track"
                strokeWidth="7"
                fill="none"
              />
              <circle
                cx="42"
                cy="42"
                r={radius}
                className="score-ring-fill"
                strokeWidth="7"
                fill="none"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                transform="rotate(-90 42 42)"
              />
            </svg>
            <div className="score-value">
              <span className="score-number">{parsed.score}</span>
              <span className="score-denom">/10</span>
            </div>
          </div>
          <div className="score-summary">
            <span className="score-label">Critic Assessment</span>
            {parsed.verdict && <p className="verdict-lead">{parsed.verdict}</p>}
          </div>
        </div>
      )}

      {parsed.score === null && parsed.verdict && (
        <section className="review-section">
          <h3>Final Verdict</h3>
          <p className="verdict-lead">{parsed.verdict}</p>
        </section>
      )}

      {parsed.strengths.length > 0 && (
        <section className="review-section">
          <h3>Strengths</h3>
          <ul className="review-list strengths-list">
            {parsed.strengths.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </section>
      )}

      {parsed.improvements.length > 0 && (
        <section className="review-section">
          <h3>Areas for Improvement</h3>
          <ul className="review-list improvements-list">
            {parsed.improvements.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </section>
      )}

      <div className="raw-sources-block">
        <button
          type="button"
          className="text-button"
          onClick={() => setShowRaw((prev) => !prev)}
          aria-expanded={showRaw}
        >
          <span>{showRaw ? "Hide original response" : "View original critic response"}</span>
          <ChevronDownIcon />
        </button>
        {showRaw && (
          <div className="raw-notes-content">
            <div className="markdown-body">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{criticText}</ReactMarkdown>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function SourceDetailsSheetBody({ source }) {
  if (!source) return null;
  return (
    <div className="sheet-detail-stack">
      <div className="source-detail-meta">
        <span className="source-domain">{source.domain || "Web source"}</span>
        {source.scraped && <span className="scraped-badge">Scraped</span>}
      </div>
      {source.title && <h3 className="sheet-detail-title">{source.title}</h3>}
      <p className="sheet-url">{source.url}</p>
      {source.snippet && (
        <div className="sheet-detail-block">
          <h4>Search Snippet</h4>
          <p>{source.snippet}</p>
        </div>
      )}
      {source.scrapedSummary && (
        <div className="sheet-detail-block">
          <h4>Reader Agent Summary</h4>
          <div className="markdown-body">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                a: ({ node, ...props }) => (
                  <a {...props} target="_blank" rel="noopener noreferrer" />
                ),
              }}
            >
              {source.scrapedSummary}
            </ReactMarkdown>
          </div>
        </div>
      )}
      <a
        href={source.url}
        target="_blank"
        rel="noopener noreferrer"
        className="primary-button sheet-primary-link"
      >
        <span>Visit original website</span>
        <ExternalLinkIcon />
      </a>
    </div>
  );
}
