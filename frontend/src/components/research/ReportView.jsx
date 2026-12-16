import { useEffect, useState } from "react";
import { extractHeadings, slugifyHeading } from "../../utils/markdown.js";
import Markdown from "../common/Markdown.jsx";
import { CopyIcon, DownloadIcon, ListIcon, ShareIcon } from "../Icons.jsx";

function getNodeText(node) {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(getNodeText).join("");
  }
  if (node && typeof node === "object" && node.props?.children !== undefined) {
    return getNodeText(node.props.children);
  }
  return "";
}

export default function ReportView({
  report,
  isRunning,
  isStreamingWriter,
  onCopy,
  onDownload,
  onShare,
  onOpenToc,
}) {
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const headings = extractHeadings(report);

  useEffect(() => {
    if (!isStreamingWriter || !report) {
      setShowJumpToLatest(false);
      return undefined;
    }

    const checkScroll = () => {
      const distanceFromBottom =
        document.documentElement.scrollHeight -
        (window.scrollY + window.innerHeight);
      setShowJumpToLatest(distanceFromBottom > 180);
    };

    checkScroll();
    window.addEventListener("scroll", checkScroll, { passive: true });
    return () => window.removeEventListener("scroll", checkScroll);
  }, [isStreamingWriter, report]);

  const jumpToLatest = () => {
    window.scrollTo({
      top: document.documentElement.scrollHeight,
      behavior: "smooth",
    });
  };

  if (!report) {
    return (
      <div className="empty-panel">
        <p className="empty-title">
          {isRunning ? "Preparing research report" : "No report generated yet"}
        </p>
        <p className="empty-description">
          {isRunning
            ? "The writer stage streams the report here as soon as search and reading finish."
            : "Start a research topic from Home or reopen a saved session from History."}
        </p>
      </div>
    );
  }

  const slugCounts = {};
  const createHeading = (Tag) =>
    function Heading({ node, children, ...props }) {
      const text = getNodeText(children).trim();
      const baseSlug = slugifyHeading(text);
      const seen = slugCounts[baseSlug] || 0;
      slugCounts[baseSlug] = seen + 1;
      const id = seen === 0 ? baseSlug : `${baseSlug}-${seen + 1}`;
      return (
        <Tag id={id} {...props}>
          {children}
        </Tag>
      );
    };

  return (
    <div className="report-wrapper">
      <div className="report-actions" role="toolbar" aria-label="Report actions">
        <button
          type="button"
          className="action-chip"
          onClick={onOpenToc}
          disabled={headings.length === 0}
        >
          <ListIcon />
          <span>Contents</span>
        </button>
        <button type="button" className="action-chip" onClick={onCopy}>
          <CopyIcon />
          <span>Copy</span>
        </button>
        <button type="button" className="action-chip" onClick={onDownload}>
          <DownloadIcon />
          <span>Markdown</span>
        </button>
        <button type="button" className="action-chip" onClick={onShare}>
          <ShareIcon />
          <span>Share</span>
        </button>
      </div>

      <article className="report-document">
        <div className="markdown-body">
          <Markdown
            components={{
              h1: createHeading("h1"),
              h2: createHeading("h2"),
              h3: createHeading("h3"),
              table: ({ node, ...props }) => (
                <div className="table-wrap">
                  <table {...props} />
                </div>
              ),
            }}
          >
            {report}
          </Markdown>
        </div>
        {isStreamingWriter && (
          <div className="streaming-indicator" aria-live="polite">
            <span className="node-pulse" aria-hidden="true" />
            <span>Writing report...</span>
          </div>
        )}
      </article>

      {showJumpToLatest && (
        <button
          type="button"
          className="jump-latest-button"
          onClick={jumpToLatest}
        >
          Jump to latest
        </button>
      )}
    </div>
  );
}
