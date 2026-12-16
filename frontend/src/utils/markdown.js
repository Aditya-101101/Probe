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
