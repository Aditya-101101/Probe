export default function ConnectionPill({ backendStatus, onCheck }) {
  return (
    <button
      type="button"
      className={`connection-pill status-${backendStatus}`}
      onClick={() => onCheck()}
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
}
