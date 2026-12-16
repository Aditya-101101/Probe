import { useCallback } from "react";
import { slugifyFilename } from "../utils/format.js";

export function useReportActions(showToast) {
  const copyReport = useCallback(
    async (text) => {
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        showToast("Report copied to clipboard");
      } catch {
        showToast("Unable to copy report");
      }
    },
    [showToast]
  );

  const downloadReport = useCallback(
    (text, topic) => {
      if (!text) return;
      const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = slugifyFilename(topic);
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showToast("Markdown report downloaded");
    },
    [showToast]
  );

  const shareReport = useCallback(
    async (text, topic) => {
      if (!text) return;
      if (typeof navigator.share === "function") {
        try {
          await navigator.share({
            title: topic || "Research Report",
            text,
          });
          return;
        } catch (err) {
          if (err?.name === "AbortError") return;
        }
      }
      try {
        await navigator.clipboard.writeText(text);
        showToast("Sharing unavailable — report copied");
      } catch {
        showToast("Could not share report");
      }
    },
    [showToast]
  );

  return { copyReport, downloadReport, shareReport };
}
