import { stripInlineMarkdown } from "./markdown.js";

function cleanUrl(rawUrl) {
  return rawUrl.replace(/[),.;:!?\]>'"]+$/, "");
}

function getDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
}

function isSafeHttpUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

const READER_FAILURE_PATTERN =
  /\b(?:no (?:external )?(?:web\s*page|page) could be retrieved|could not scrape url|scraping failed|unable to retrieve (?:any )?(?:page|source))\b/i;

function isReaderFailureNote(readerText) {
  return Boolean(readerText && READER_FAILURE_PATTERN.test(readerText));
}

export function extractSources(searchText, readerText) {
  const sourcesMap = new Map();
  const readerUrls = new Set();

  if (readerText && !isReaderFailureNote(readerText)) {
    const readerMatches = readerText.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/g) || [];
    for (const raw of readerMatches) {
      const url = cleanUrl(raw);
      if (isSafeHttpUrl(url)) {
        readerUrls.add(url);
      }
    }
  }

  if (searchText) {
    const lines = searchText.split("\n");
    let pendingTitle = "";

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i].trim();

      const titleMatch = line.match(/^(?:[-*]\s*)?(?:\*\*)?Title(?:\*\*)?:\s*(.+)$/i);
      if (titleMatch) {
        pendingTitle = stripInlineMarkdown(titleMatch[1]);
        continue;
      }

      const mdLinks = [...line.matchAll(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g)];
      for (const match of mdLinks) {
        const label = stripInlineMarkdown(match[1]);
        const url = cleanUrl(match[2]);
        if (!isSafeHttpUrl(url)) continue;
        if (!sourcesMap.has(url)) {
          sourcesMap.set(url, {
            url,
            domain: getDomain(url),
            title: label && label !== url ? label : pendingTitle || "",
            snippet: "",
            scraped: readerUrls.has(url),
            scrapedSummary: readerUrls.has(url) ? readerText : "",
          });
        }
        pendingTitle = "";
      }

      const bareMatches = line.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/g) || [];
      for (const raw of bareMatches) {
        const url = cleanUrl(raw);
        if (!isSafeHttpUrl(url)) continue;

        let snippet = "";
        const nextLine = lines[i + 1]?.trim() || "";
        const snippetMatch = nextLine.match(/^(?:[-*]\s*)?(?:\*\*)?Snippet(?:\*\*)?:\s*(.+)$/i);
        if (snippetMatch) {
          snippet = stripInlineMarkdown(snippetMatch[1]);
        }

        if (!sourcesMap.has(url)) {
          sourcesMap.set(url, {
            url,
            domain: getDomain(url),
            title: pendingTitle || "",
            snippet,
            scraped: readerUrls.has(url),
            scrapedSummary: readerUrls.has(url) ? readerText : "",
          });
        } else if (snippet && !sourcesMap.get(url).snippet) {
          sourcesMap.get(url).snippet = snippet;
        }
        pendingTitle = "";
      }
    }
  }

  for (const url of readerUrls) {
    if (!sourcesMap.has(url)) {
      sourcesMap.set(url, {
        url,
        domain: getDomain(url),
        title: "",
        snippet: "",
        scraped: true,
        scrapedSummary: readerText,
      });
    }
  }

  return Array.from(sourcesMap.values());
}
