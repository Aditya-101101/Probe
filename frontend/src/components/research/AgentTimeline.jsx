import { useState } from "react";
import { STAGES } from "../../constants.js";
import { formatDuration, formatElapsed } from "../../utils/format.js";
import { AlertIcon, CheckIcon, ChevronDownIcon } from "../Icons.jsx";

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

export default function AgentTimeline({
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
