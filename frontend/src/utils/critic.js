import { stripInlineMarkdown } from "./markdown.js";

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
