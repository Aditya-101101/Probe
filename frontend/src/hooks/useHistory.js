import { useCallback, useState } from "react";
import { loadHistory, saveHistory } from "../utils/storage.js";

export function useHistory(query = "") {
  const [history, setHistory] = useState(loadHistory);

  const add = useCallback((record) => {
    setHistory((prev) => saveHistory([record, ...prev]));
  }, []);

  const remove = useCallback((id) => {
    setHistory((prev) => saveHistory(prev.filter((item) => item.id !== id)));
  }, []);

  const clear = useCallback(() => {
    setHistory(saveHistory([]));
  }, []);

  const filtered = history.filter((item) => {
    if (!query.trim()) return true;
    return item.topic.toLowerCase().includes(query.trim().toLowerCase());
  });

  return { history, filtered, add, remove, clear };
}
