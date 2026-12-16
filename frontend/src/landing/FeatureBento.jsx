import { CheckIcon } from "../components/Icons.jsx";
import { AGENT_NODES } from "./content.js";

export default function FeatureBento({ historyCount }) {
  return (
    <section
      id="features"
      className="landing-section reveal-section"
      data-reveal
    >
      <div className="section-intro">
        <span className="visual-badge">Capabilities</span>
        <h2 className="section-heading">Built for real inquiry.</h2>
        <p className="section-subtitle">
          Every stage stays transparent, inspectable, and grounded in what
          the pipeline actually outputs.
        </p>
      </div>

      <div className="bento-grid">
        <article className="bento-card bento-span-7">
          <div className="bento-visual bento-pipeline">
            {AGENT_NODES.map((node) => (
              <div key={node.id} className="bento-stage-chip">
                <span className="bento-stage-dot">
                  <CheckIcon size={11} />
                </span>
                <span className="bento-stage-label">{node.name}</span>
              </div>
            ))}
          </div>
          <h3>Research that thinks in stages</h3>
          <p>
            Follow Search, Reader, Writer, and Critic in a compact vertical
            timeline with actual per-stage execution durations.
          </p>
        </article>

        <article className="bento-card bento-span-5">
          <div className="bento-visual bento-sources">
            <div className="mini-source-pill">
              <span>nature.com</span>
              <span className="scraped-badge">Scraped</span>
            </div>
            <div className="mini-source-pill">
              <span>arxiv.org</span>
              <span className="mini-url-tag">URL</span>
            </div>
            <div className="mini-source-pill">
              <span>iea.org</span>
              <span className="mini-url-tag">URL</span>
            </div>
          </div>
          <h3>The web, distilled</h3>
          <p>
            Inspect discovered domains, search snippets, and scraped page
            summaries in dedicated detail sheets.
          </p>
        </article>

        <article className="bento-card bento-span-5">
          <div className="bento-visual bento-writing">
            <span className="mini-serif-title">Key Findings</span>
            <div className="mini-prose-lines">
              <span />
              <span className="short" />
            </div>
            <span className="mini-stream-pill">Streaming Markdown</span>
          </div>
          <h3>Watch knowledge take shape</h3>
          <p>
            Reports stream token-by-token via SSE with generated table of
            contents, Markdown export, and native sharing.
          </p>
        </article>

        <article className="bento-card bento-span-7">
          <div className="bento-visual bento-critic">
            <span className="mini-score-badge">8.5 / 10</span>
            <div className="mini-critic-pills">
              <span>Strengths</span>
              <span>Areas to improve</span>
              <span>Final verdict</span>
            </div>
          </div>
          <h3>An answer that gets questioned</h3>
          <p>
            Every finished report receives a structured Critic review
            highlighting strong arguments and areas worth scrutinizing.
          </p>
        </article>

        <article className="bento-card bento-span-6">
          <div className="bento-visual bento-history">
            <div className="mini-history-row">
              <span>Local-first architecture</span>
              <span>24.1s</span>
            </div>
            <div className="mini-history-row">
              <span>CRISPR trial updates</span>
              <span>31.6s</span>
            </div>
          </div>
          <h3>Your curiosity, remembered</h3>
          <p>
            Completed sessions save locally in your browser
            {historyCount > 0
              ? ` (${historyCount} currently saved)`
              : ""}{" "}
            so you can search and reopen past reports offline.
          </p>
        </article>

        <article className="bento-card bento-span-6">
          <div className="bento-visual bento-mobile">
            <div className="mini-phone-shell">
              <div className="mini-phone-bar" />
              <div className="mini-phone-lines">
                <span />
                <span className="short" />
              </div>
              <div className="mini-phone-nav">
                <span>Home</span>
                <span className="active">Research</span>
                <span>History</span>
                <span>Settings</span>
              </div>
            </div>
          </div>
          <h3>Research anywhere</h3>
          <p>
            Designed mobile-first with bottom navigation, safe-area support,
            and bottom sheets that keep active pipelines uninterrupted.
          </p>
        </article>
      </div>
    </section>
  );
}
