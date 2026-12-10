const HISTORY_KEY = "research_studio_history_v1";
const THEME_KEY = "research_studio_theme_v1";
const MAX_HISTORY_ITEMS = 50;

export function loadTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "light" || saved === "dark" || saved === "system") {
      return saved;
    }
  } catch {
    // Ignore storage access errors.
  }
  return "light";
}

export function saveTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore storage quota or access errors.
  }
}

export function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === "system") {
    const prefersDark =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    root.dataset.theme = prefersDark ? "dark" : "light";
  } else {
    root.dataset.theme = theme;
  }
}

function isValidHistoryItem(item) {
  return (
    item &&
    typeof item === "object" &&
    typeof item.id === "string" &&
    typeof item.topic === "string" &&
    typeof item.createdAt === "string"
  );
}

export function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isValidHistoryItem)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch {
    return [];
  }
}

export function saveHistory(items) {
  const trimmed = items.slice(0, MAX_HISTORY_ITEMS);
  for (let limit = trimmed.length; limit >= 0; limit -= 1) {
    const candidate = trimmed.slice(0, limit);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(candidate));
      return candidate;
    } catch {
      // Retry with fewer entries if storage quota is exceeded.
    }
  }
  return [];
}

export function formatDuration(seconds) {
  if (typeof seconds !== "number" || Number.isNaN(seconds) || seconds < 0) {
    return "—";
  }
  if (seconds < 60) {
    return `${seconds.toFixed(1)}s`;
  }
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return `${mins}m ${secs}s`;
}

export function formatElapsed(seconds) {
  if (typeof seconds !== "number" || seconds < 0) return "0s";
  if (seconds < 60) return `${Math.floor(seconds)}s`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function formatDateTime(isoString) {
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function slugifyFilename(text) {
  const clean = (text || "research-report")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${clean || "research-report"}.md`;
}

export function stripInlineMarkdown(text) {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[`*_~]/g, "")
    .replace(/\s+#*$/, "")
    .trim();
}

export function slugifyHeading(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-") || "section";
}

export function extractHeadings(markdown) {
  if (!markdown) return [];
  const headings = [];
  const counts = {};
  let inCodeFence = false;

  for (const rawLine of markdown.split("\n")) {
    const line = rawLine.trim();
    if (line.startsWith("```") || line.startsWith("~~~")) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;

    const match = line.match(/^(#{1,3})\s+(.+)$/);
    if (!match) continue;

    const level = match[1].length;
    const text = stripInlineMarkdown(match[2]);
    if (!text) continue;

    const baseSlug = slugifyHeading(text);
    const seen = counts[baseSlug] || 0;
    counts[baseSlug] = seen + 1;
    const id = seen === 0 ? baseSlug : `${baseSlug}-${seen + 1}`;
    headings.push({ id, level, text });
  }

  return headings;
}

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

export function extractSources(searchText, readerText) {
  const sourcesMap = new Map();
  const readerUrls = new Set();

  if (readerText) {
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

export function parseCriticFeedback(text) {
  if (!text || !text.trim()) {
    return null;
  }

  const scoreMatch = text.match(/Score\s*:\s*(\d+(?:\.\d+)?)\s*\/\s*10/i);
  const score = scoreMatch ? Math.min(10, Math.max(0, Number(scoreMatch[1]))) : null;

  const strengths = [];
  const improvements = [];
  let verdict = "";
  let section = null;

  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;

    if (/^(?:#{1,4}\s*)?(?:\*\*)?Strengths(?:\*\*)?\s*:?$/i.test(line)) {
      section = "strengths";
      continue;
    }
    if (
      /^(?:#{1,4}\s*)?(?:\*\*)?Areas\s+(?:to|for)\s+Improve(?:ment)?(?:\*\*)?\s*:?$/i.test(
        line
      )
    ) {
      section = "improvements";
      continue;
    }
    const verdictHeader = line.match(
      /^(?:#{1,4}\s*)?(?:\*\*)?(?:One\s+line\s+verdict|Final\s+verdict|Verdict)(?:\*\*)?\s*:\s*(.*)$/i
    );
    if (verdictHeader) {
      section = "verdict";
      if (verdictHeader[1].trim()) {
        verdict = stripInlineMarkdown(verdictHeader[1].trim());
      }
      continue;
    }

    if (section === "strengths" || section === "improvements") {
      const bullet = line.match(/^(?:[-*]|\d+\.)\s+(.+)$/);
      const item = bullet ? bullet[1].trim() : line;
      if (section === "strengths") strengths.push(item);
      else improvements.push(item);
    } else if (section === "verdict") {
      verdict = verdict ? `${verdict} ${line}` : line;
    }
  }

  const hasStructure =
    score !== null || strengths.length > 0 || improvements.length > 0 || Boolean(verdict);

  if (!hasStructure) {
    return null;
  }

  return {
    score,
    strengths,
    improvements,
    verdict: verdict.trim(),
  };
}
