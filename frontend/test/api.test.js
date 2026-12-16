import assert from "node:assert/strict";
import test from "node:test";
import { streamResearch } from "../src/api.js";

function makeSseStream(chunks) {
  const encoder = new TextEncoder();
  let index = 0;
  return new ReadableStream({
    pull(controller) {
      if (index < chunks.length) {
        controller.enqueue(encoder.encode(chunks[index]));
        index += 1;
      } else {
        controller.close();
      }
    },
  });
}

test("streamResearch rejects when SSE closes without complete or error", async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  globalThis.fetch = async () =>
    new Response(
      makeSseStream([
        'data: {"type":"stage_start","stage":"search"}\n\n',
        'data: {"type":"stage_complete","stage":"search","content":"ok","duration":0.5}\n\n',
      ]),
      { status: 200, headers: { "Content-Type": "text/event-stream" } }
    );

  const received = [];
  await assert.rejects(
    () =>
      streamResearch("Test topic", {
        signal: new AbortController().signal,
        onEvent: (ev) => received.push(ev),
      }),
    /Streaming connection closed unexpectedly\./
  );
  assert.equal(received.length, 2);
});

test("streamResearch stops delivering buffered frames once signal is aborted", async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const controller = new AbortController();
  globalThis.fetch = async () =>
    new Response(
      makeSseStream([
        'data: {"type":"stage_start","stage":"search"}\n\n' +
          'data: {"type":"stage_complete","stage":"search","content":"late","duration":0.1}\n\n',
      ]),
      { status: 200, headers: { "Content-Type": "text/event-stream" } }
    );

  const received = [];
  await streamResearch("Test topic", {
    signal: controller.signal,
    onEvent: (ev) => {
      received.push(ev);
      controller.abort();
    },
  });

  assert.equal(received.length, 1);
  assert.equal(received[0].type, "stage_start");
});
