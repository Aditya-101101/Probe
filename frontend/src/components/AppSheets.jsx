import { STAGES } from "../constants.js";
import { formatDateTime, formatDuration } from "../utils/format.js";
import BottomSheet from "./BottomSheet.jsx";
import SourceDetails from "./research/SourceDetails.jsx";

export default function AppSheets({
  sheet,
  onClose,
  displayedSession,
  historyCount,
  onOpenArchive,
  onCopyReport,
  onDeleteHistoryItem,
  onClearAllHistory,
}) {
  return (
    <>
      <BottomSheet
        isOpen={sheet.type === "stage"}
        onClose={onClose}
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
        onClose={onClose}
        title="Source Details"
      >
        {sheet.type === "source" && <SourceDetails source={sheet.payload} />}
      </BottomSheet>

      <BottomSheet
        isOpen={sheet.type === "toc"}
        onClose={onClose}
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
                  onClose();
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
        onClose={onClose}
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
                onOpenArchive(sheet.payload);
                onClose();
              }}
            >
              Open archived report
            </button>
            {sheet.payload.report && (
              <button
                type="button"
                className="secondary-button sheet-full-btn"
                onClick={() => {
                  onCopyReport(sheet.payload.report);
                  onClose();
                }}
              >
                Copy report Markdown
              </button>
            )}
            <button
              type="button"
              className="secondary-button sheet-full-btn danger-text"
              onClick={() => onDeleteHistoryItem(sheet.payload.id)}
            >
              Delete session
            </button>
          </div>
        )}
      </BottomSheet>

      <BottomSheet
        isOpen={sheet.type === "confirmClearHistory"}
        onClose={onClose}
        title="Clear Research History"
      >
        <div className="sheet-action-list">
          <p className="sheet-confirm-text">
            Remove all {historyCount} saved research sessions from this
            browser? This cannot be undone.
          </p>
          <button
            type="button"
            className="danger-button sheet-full-btn"
            onClick={onClearAllHistory}
          >
            Clear all history
          </button>
          <button
            type="button"
            className="secondary-button sheet-full-btn"
            onClick={onClose}
          >
            Cancel
          </button>
        </div>
      </BottomSheet>
    </>
  );
}
