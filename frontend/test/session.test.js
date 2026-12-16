import assert from "node:assert/strict";
import test from "node:test";
import {
  applyResearchEvent,
  createInitialOutputs,
  createInitialStages,
  resetRunningStagesToPending,
} from "../src/research/session.js";

function makeSnapshot(topic = "Solid-state batteries") {
  return {
    id: "res-1000",
    topic,
    stages: createInitialStages(),
    outputs: createInitialOutputs(),
    totalDuration: null,
    activityLog: [],
    createdAt: "2026-12-17T00:00:00.000Z",
    writerStreamLogged: false,
  };
}

test("applyResearchEvent handles full success path and builds history record", () => {
  const snapshot = makeSnapshot();

  let res = applyResearchEvent(snapshot, { type: "stage_start", stage: "search" });
  assert.equal(res.patch.stages.search.status, "running");
  assert.equal(res.completedRecord, null);

  res = applyResearchEvent(snapshot, {
    type: "stage_complete",
    stage: "search",
    content: "Title: Paper\nURL: https://example.com\nSnippet: Facts",
    duration: 1.2,
  });
  assert.equal(res.patch.stages.search.status, "completed");
  assert.equal(res.patch.stages.search.duration, 1.2);
  assert.match(res.patch.outputs.search, /example\.com/);

  applyResearchEvent(snapshot, { type: "stage_start", stage: "reader" });
  applyResearchEvent(snapshot, {
    type: "stage_complete",
    stage: "reader",
    content: "Scraped summary",
    duration: 1.5,
  });

  applyResearchEvent(snapshot, { type: "stage_start", stage: "writer" });
  applyResearchEvent(snapshot, { type: "report_chunk", content: "# Report\n" });
  applyResearchEvent(snapshot, { type: "report_chunk", content: "Body text" });

  const streamLogs = snapshot.activityLog.filter(
    (entry) => entry.message === "Streaming report output"
  );
  assert.equal(streamLogs.length, 1);
  assert.equal(snapshot.outputs.report, "# Report\nBody text");

  applyResearchEvent(snapshot, {
    type: "stage_complete",
    stage: "writer",
    content: "# Report\nBody text",
    duration: 2.1,
  });

  applyResearchEvent(snapshot, { type: "stage_start", stage: "critic" });
  applyResearchEvent(snapshot, {
    type: "stage_complete",
    stage: "critic",
    content: "Score: 9/10",
    duration: 0.9,
  });

  const finalRes = applyResearchEvent(snapshot, {
    type: "complete",
    duration: 5.7,
  });
  assert.equal(finalRes.patch.totalDuration, 5.7);
  assert.ok(finalRes.completedRecord);
  assert.equal(finalRes.completedRecord.id, "res-1000");
  assert.equal(finalRes.completedRecord.topic, "Solid-state batteries");
  assert.equal(finalRes.completedRecord.report, "# Report\nBody text");
  assert.equal(finalRes.completedRecord.duration, 5.7);
  assert.equal(finalRes.completedRecord.stages.critic.status, "completed");
});

test("applyResearchEvent marks running stage failed on error and emits no record", () => {
  const snapshot = makeSnapshot();

  applyResearchEvent(snapshot, { type: "stage_start", stage: "search" });
  applyResearchEvent(snapshot, {
    type: "stage_complete",
    stage: "search",
    content: "Search output",
    duration: 0.8,
  });
  applyResearchEvent(snapshot, { type: "stage_start", stage: "reader" });

  const errRes = applyResearchEvent(snapshot, {
    type: "error",
    message: "Rate limit reached.",
  });

  assert.equal(errRes.completedRecord, null);
  assert.equal(errRes.patch.error, "Rate limit reached.");
  assert.equal(errRes.patch.stages.search.status, "completed");
  assert.equal(errRes.patch.stages.reader.status, "failed");
  assert.equal(errRes.patch.stages.writer.status, "pending");
  assert.equal(snapshot.activityLog.at(-1).kind, "error");
});

test("applyResearchEvent preserves partial streamed chunks and ignores invalid events", () => {
  const snapshot = makeSnapshot();

  applyResearchEvent(snapshot, { type: "stage_start", stage: "writer" });
  applyResearchEvent(snapshot, { type: "report_chunk", content: "Part 1 " });
  applyResearchEvent(snapshot, { type: "report_chunk", content: "Part 2" });

  // Empty writer content on stage_complete keeps accumulated chunks
  const writerDone = applyResearchEvent(snapshot, {
    type: "stage_complete",
    stage: "writer",
    content: "",
    duration: 1.0,
  });
  assert.equal(writerDone.patch.outputs.report, "Part 1 Part 2");

  // Unknown stage and event types are no-ops
  assert.equal(
    applyResearchEvent(snapshot, { type: "stage_start", stage: "unknown" }),
    null
  );
  assert.equal(applyResearchEvent(snapshot, { type: "noop" }), null);

  // Mid-stream error keeps partial report while failing active stage
  applyResearchEvent(snapshot, { type: "stage_start", stage: "critic" });
  const errRes = applyResearchEvent(snapshot, { type: "error" });
  assert.equal(errRes.patch.error, "Research execution failed.");
  assert.equal(errRes.patch.stages.critic.status, "failed");
  assert.equal(snapshot.outputs.report, "Part 1 Part 2");
});

test("resetRunningStagesToPending clears running status without altering completed stages", () => {
  const snapshot = makeSnapshot();
  applyResearchEvent(snapshot, { type: "stage_start", stage: "search" });
  applyResearchEvent(snapshot, {
    type: "stage_complete",
    stage: "search",
    content: "ok",
    duration: 0.5,
  });
  applyResearchEvent(snapshot, { type: "stage_start", stage: "writer" });

  const stages = resetRunningStagesToPending(snapshot);
  assert.equal(stages.search.status, "completed");
  assert.equal(stages.writer.status, "pending");
});
