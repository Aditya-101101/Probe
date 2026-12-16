import { useCallback, useEffect, useRef, useState } from "react";
import { streamResearch } from "../api.js";
import {
  applyResearchEvent,
  createEmptySession,
  createInitialOutputs,
  createInitialStages,
  makeActivityEntry,
  markRunningStagesFailed,
  resetRunningStagesToPending,
} from "../research/session.js";

export function useResearchSession({ onStart, onComplete, onBackendStatus }) {
  const [liveSession, setLiveSession] = useState(createEmptySession);
  const abortControllerRef = useRef(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const start = useCallback(
    async (rawTopic) => {
      const trimmed = rawTopic.trim();
      if (!trimmed || liveSession.isRunning) {
        return;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const startedAt = Date.now();
      const createdAt = new Date().toISOString();
      const sessionId = `res-${startedAt}`;

      const snapshot = {
        id: sessionId,
        topic: trimmed,
        stages: createInitialStages(),
        outputs: createInitialOutputs(),
        totalDuration: null,
        activityLog: [makeActivityEntry(`Research started: "${trimmed}"`, "info")],
        createdAt,
        writerStreamLogged: false,
      };

      onStart?.();
      setLiveSession({
        ...snapshot,
        isRunning: true,
        startedAt,
        error: "",
        stoppedByUser: false,
      });

      const handleEvent = (event) => {
        if (abortControllerRef.current !== controller) {
          return;
        }
        const result = applyResearchEvent(snapshot, event);
        if (!result) return;
        setLiveSession((prev) => ({
          ...prev,
          ...result.patch,
        }));
        if (result.completedRecord) {
          onComplete?.(result.completedRecord);
        }
      };

      try {
        await streamResearch(trimmed, {
          signal: controller.signal,
          onEvent: handleEvent,
        });
        if (abortControllerRef.current === controller) {
          onBackendStatus?.("connected");
        }
      } catch (err) {
        if (abortControllerRef.current !== controller) {
          return;
        }
        if (err.name === "AbortError") {
          const stages = resetRunningStagesToPending(snapshot);
          snapshot.activityLog = [
            ...snapshot.activityLog,
            makeActivityEntry(
              "Stream stopped in browser (backend task may finish on server)",
              "error"
            ),
          ];
          setLiveSession((prev) => ({
            ...prev,
            stages,
            stoppedByUser: true,
            activityLog: snapshot.activityLog,
          }));
          return;
        }
        const message =
          err.message || "Failed to connect to the research backend.";
        const stages = markRunningStagesFailed(snapshot);
        snapshot.activityLog = [
          ...snapshot.activityLog,
          makeActivityEntry(message, "error"),
        ];
        setLiveSession((prev) => ({
          ...prev,
          stages,
          error: message,
          activityLog: snapshot.activityLog,
        }));
        if (err.message?.includes("Failed to fetch")) {
          onBackendStatus?.("disconnected");
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
          setLiveSession((prev) => ({
            ...prev,
            isRunning: false,
          }));
        }
      }
    },
    [liveSession.isRunning, onBackendStatus, onComplete, onStart]
  );

  const stop = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  return {
    liveSession,
    start,
    stop,
  };
}
