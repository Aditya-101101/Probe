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
