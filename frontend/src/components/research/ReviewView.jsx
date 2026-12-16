import { useState } from "react";
import { parseCriticFeedback } from "../../utils/critic.js";
import Markdown from "../common/Markdown.jsx";
import { ChevronDownIcon } from "../Icons.jsx";

export default function ReviewView({ criticText, isRunning }) {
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
          <Markdown externalLinks={false}>{criticText}</Markdown>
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
              <Markdown externalLinks={false}>{criticText}</Markdown>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
