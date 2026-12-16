import Markdown from "../common/Markdown.jsx";
import { ExternalLinkIcon } from "../Icons.jsx";

export default function SourceDetails({ source }) {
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
            <Markdown>{source.scrapedSummary}</Markdown>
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
