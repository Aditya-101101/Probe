import { STAGE_COMPLETE_LABELS, STAGE_START_LABELS } from "../constants.js";

export function createInitialStages() {
  return {
    search: { status: "pending", duration: null },
    reader: { status: "pending", duration: null },
    writer: { status: "pending", duration: null },
    critic: { status: "pending", duration: null },
  };
}

export function createInitialOutputs() {
  return {
    report: "",
    search: "",
    reader: "",
    critic: "",
  };
}

export function createEmptySession() {
  return {
    id: null,
    topic: "",
    isRunning: false,
    stages: createInitialStages(),
    outputs: createInitialOutputs(),
    totalDuration: null,
    startedAt: null,
    error: "",
    stoppedByUser: false,
    activityLog: [],
    createdAt: null,
  };
}

function formatClockTime() {
  return new Date().toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function makeActivityEntry(message, kind = "info", duration = null) {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    message,
    kind,
    duration,
    timestamp: formatClockTime(),
  };
}

export function toDisplayedSession(liveSession, viewingArchive) {
  if (viewingArchive) {
    return {
      topic: viewingArchive.topic,
      isRunning: false,
      stages: viewingArchive.stages || createInitialStages(),
      outputs: {
        report: viewingArchive.report || "",
        search: viewingArchive.search || "",
        reader: viewingArchive.reader || "",
        critic: viewingArchive.critic || "",
      },
      totalDuration: viewingArchive.duration ?? null,
      error: "",
      stoppedByUser: false,
      activityLog: viewingArchive.activityLog || [],
      createdAt: viewingArchive.createdAt,
      isArchived: true,
    };
  }
  return {
    ...liveSession,
    isArchived: false,
  };
}

function updateRunningStages(snapshot, nextStatus) {
  for (const key of Object.keys(snapshot.stages)) {
    if (snapshot.stages[key].status === "running") {
      snapshot.stages[key] = { ...snapshot.stages[key], status: nextStatus };
    }
  }
  return { ...snapshot.stages };
}

export function markRunningStagesFailed(snapshot) {
  return updateRunningStages(snapshot, "failed");
}

export function resetRunningStagesToPending(snapshot) {
  return updateRunningStages(snapshot, "pending");
}

export function applyResearchEvent(snapshot, event) {
  if (!event || typeof event !== "object") return null;

  switch (event.type) {
    case "stage_start": {
      const { stage } = event;
      if (!stage || !snapshot.stages[stage]) return null;
      snapshot.stages[stage] = { status: "running", duration: null };
      snapshot.activityLog = [
        ...snapshot.activityLog,
        makeActivityEntry(
          STAGE_START_LABELS[stage] || `${stage} started`,
          "running"
        ),
      ];
      return {
        patch: {
          stages: { ...snapshot.stages },
          activityLog: snapshot.activityLog,
        },
        completedRecord: null,
      };
    }
    case "report_chunk": {
      if (typeof event.content !== "string") return null;
      snapshot.outputs.report += event.content;
      if (!snapshot.writerStreamLogged) {
        snapshot.writerStreamLogged = true;
        snapshot.activityLog = [
          ...snapshot.activityLog,
          makeActivityEntry("Streaming report output", "info"),
        ];
      }
      return {
        patch: {
          outputs: { ...snapshot.outputs },
          activityLog: snapshot.activityLog,
        },
        completedRecord: null,
      };
    }
    case "stage_complete": {
      const { stage, content, duration } = event;
      if (!stage || !snapshot.stages[stage]) return null;
      const stageDuration = typeof duration === "number" ? duration : null;
      snapshot.stages[stage] = {
        status: "completed",
        duration: stageDuration,
      };
      if (typeof content === "string") {
        if (stage === "writer") {
          snapshot.outputs.report = content || snapshot.outputs.report;
        } else {
          snapshot.outputs[stage] = content;
        }
      }
      snapshot.activityLog = [
        ...snapshot.activityLog,
        makeActivityEntry(
          STAGE_COMPLETE_LABELS[stage] || `${stage} completed`,
          "success",
          stageDuration
        ),
      ];
      return {
        patch: {
          stages: { ...snapshot.stages },
          outputs: { ...snapshot.outputs },
          activityLog: snapshot.activityLog,
        },
        completedRecord: null,
      };
    }
    case "complete": {
      const total = typeof event.duration === "number" ? event.duration : null;
      snapshot.totalDuration = total;
      snapshot.activityLog = [
        ...snapshot.activityLog,
        makeActivityEntry("Research completed", "success", total),
      ];
      const completedRecord = {
        id: snapshot.id,
        topic: snapshot.topic,
        report: snapshot.outputs.report,
        search: snapshot.outputs.search,
        reader: snapshot.outputs.reader,
        critic: snapshot.outputs.critic,
        stages: { ...snapshot.stages },
        duration: total,
        activityLog: snapshot.activityLog,
        createdAt: snapshot.createdAt,
      };
      return {
        patch: {
          totalDuration: total,
          activityLog: snapshot.activityLog,
        },
        completedRecord,
      };
    }
    case "error": {
      const message = event.message || "Research execution failed.";
      const stages = markRunningStagesFailed(snapshot);
      snapshot.activityLog = [
        ...snapshot.activityLog,
        makeActivityEntry(message, "error"),
      ];
      return {
        patch: {
          stages,
          error: message,
          activityLog: snapshot.activityLog,
        },
        completedRecord: null,
      };
    }
    default:
      return null;
  }
}
