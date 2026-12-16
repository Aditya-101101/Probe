import { useState } from "react";
import { extractSources } from "../../utils/sources.js";
import Markdown from "../common/Markdown.jsx";
import { ChevronDownIcon } from "../Icons.jsx";

export default function SourcesView({
  searchText,
  readerText,
  isRunning,
  onSelectSource,
}) {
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
                  <Markdown>{searchText}</Markdown>
                </div>
              </section>
            )}
            {readerText && (
              <section className="raw-note-section">
                <h3>Reader Agent</h3>
                <div className="markdown-body">
                  <Markdown>{readerText}</Markdown>
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
