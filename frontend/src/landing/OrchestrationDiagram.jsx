import { useEffect, useState } from "react";
import { AGENT_NODES } from "./content.js";

export default function OrchestrationDiagram() {
  const [autoNodeIndex, setAutoNodeIndex] = useState(0);
  const [pinnedNodeId, setPinnedNodeId] = useState(null);
  const [hoveredNodeId, setHoveredNodeId] = useState(null);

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

  const activeNodeId =
    hoveredNodeId || pinnedNodeId || AGENT_NODES[autoNodeIndex].id;
  const activeNode =
    AGENT_NODES.find((node) => node.id === activeNodeId) || AGENT_NODES[0];

  return (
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
  );
}
