import { useState } from "react";
import { PREVIEW_TABS } from "./content.js";

export default function ProductPreview() {
  const [previewTab, setPreviewTab] = useState("report");

  return (
    <section className="landing-section reveal-section" data-reveal>
      <div className="section-intro">
        <span className="visual-badge">Product preview · Sample output</span>
        <h2 className="section-heading">Beyond the search bar.</h2>
        <p className="section-subtitle">
          Don&apos;t just find information. Understand it.
        </p>
      </div>

      <div className="preview-frame">
        <div className="preview-frame-header">
          <div>
            <div className="preview-status-row">
              <span className="status-badge badge-done">Completed</span>
              <span className="preview-duration">28.4s · Illustrative preview</span>
            </div>
            <h3 className="preview-topic">
              Solid-state battery breakthroughs and commercial timelines
            </h3>
          </div>

          <div
            className="preview-tabs"
            role="tablist"
            aria-label="Workspace preview tabs"
          >
            {PREVIEW_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={previewTab === tab.id}
                className={`preview-tab ${previewTab === tab.id ? "active" : ""}`}
                onClick={() => setPreviewTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="preview-frame-body" role="tabpanel">
          {previewTab === "report" && (
            <article className="preview-report">
              <h4>Introduction</h4>
              <p>
                Solid-state batteries replace liquid organic electrolytes
                with ceramic, sulfide, or polymer separators—raising energy
                density potential while reducing thermal runaway risk.
              </p>
              <h4>Key Findings</h4>
              <ul>
                <li>
                  <strong>Sulfide &amp; oxide pathways:</strong> Automakers
                  are piloting pilot-line sulfide cells targeting faster
                  charge acceptance and lower stack pressure.
                </li>
                <li>
                  <strong>Manufacturing bottlenecks:</strong> Dry-room
                  humidity control and uniform solid-electrolyte interfaces
                  remain the primary cost hurdles before mass-market packs.
                </li>
              </ul>
              <p className="preview-footnote">
                Generated progressively in Markdown with automatic table of
                contents, copy, download, and share actions.
              </p>
            </article>
          )}

          {previewTab === "sources" && (
            <div className="preview-sources">
              <div className="preview-source-row">
                <div className="preview-source-meta">
                  <span className="source-domain">nature.com</span>
                  <span className="scraped-badge">Scraped</span>
                </div>
                <strong>
                  Interface stability in solid-state lithium metal cells
                </strong>
                <p>
                  Peer-reviewed synthesis examining dendrite suppression and
                  stack-pressure tolerances across sulfide electrolytes.
                </p>
              </div>
              <div className="preview-source-row">
                <div className="preview-source-meta">
                  <span className="source-domain">energy.gov</span>
                </div>
                <strong>
                  Next-generation battery manufacturing scale-up report
                </strong>
                <p>
                  Overview of dry-coating processes and pilot cell yield
                  benchmarks across North American facilities.
                </p>
              </div>
              <div className="preview-source-row">
                <div className="preview-source-meta">
                  <span className="source-domain">iea.org</span>
                </div>
                <strong>Global EV Outlook: Battery chemistry trends</strong>
                <p>
                  Comparative outlook on LFP, high-nickel, and emerging
                  solid-state commercialization windows.
                </p>
              </div>
            </div>
          )}

          {previewTab === "activity" && (
            <ol className="preview-activity-list">
              <li>
                <span className="preview-act-dot done" />
                <div>
                  <strong>Search Agent completed</strong>
                  <span>Querying live web sources · 4.1s</span>
                </div>
              </li>
              <li>
                <span className="preview-act-dot done" />
                <div>
                  <strong>Reader Agent completed</strong>
                  <span>Extracted primary page facts · 5.8s</span>
                </div>
              </li>
              <li>
                <span className="preview-act-dot done" />
                <div>
                  <strong>Writer completed</strong>
                  <span>Streamed structured Markdown report · 13.9s</span>
                </div>
              </li>
              <li>
                <span className="preview-act-dot done" />
                <div>
                  <strong>Critic completed</strong>
                  <span>Evaluated depth, balance, and citations · 4.6s</span>
                </div>
              </li>
            </ol>
          )}

          {previewTab === "critic" && (
            <div className="preview-critic">
              <div className="preview-score-card">
                <svg width="72" height="72" viewBox="0 0 84 84" aria-hidden="true">
                  <circle
                    cx="42"
                    cy="42"
                    r="34"
                    stroke="#EFD5B2"
                    strokeWidth="7"
                    fill="none"
                  />
                  <circle
                    cx="42"
                    cy="42"
                    r="34"
                    stroke="#A56A3E"
                    strokeWidth="7"
                    fill="none"
                    strokeDasharray="213.6"
                    strokeDashoffset="32"
                    strokeLinecap="round"
                    transform="rotate(-90 42 42)"
                  />
                </svg>
                <div>
                  <span className="preview-score-num">8.5 / 10</span>
                  <p>
                    Clear trade-off analysis between sulfide and oxide
                    designs with direct source links.
                  </p>
                </div>
              </div>
              <div className="preview-critic-cols">
                <div>
                  <strong>Strengths</strong>
                  <ul>
                    <li>Separates lab metrics from manufacturing constraints</li>
                    <li>Preserves primary technical URLs</li>
                  </ul>
                </div>
                <div>
                  <strong>Areas to Improve</strong>
                  <ul>
                    <li>Add cost-per-kWh estimates if available</li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
