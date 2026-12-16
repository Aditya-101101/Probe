import { formatDuration } from "../../utils/format.js";

export default function ActivityView({ activityLog, isRunning }) {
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
