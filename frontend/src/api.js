const API_URL = (
    import.meta.env?.VITE_API_URL || ""
).replace(/\/$/, "");


export async function checkHealth(signal) {
  const response = await fetch(`${API_URL}/api/health`, { signal });
  if (!response.ok) {
    throw new Error(`Backend health check failed (${response.status})`);
  }
  return response.json();
}

function parseSseFrame(frame) {
  const dataLines = [];
  for (const line of frame.split("\n")) {
    if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).trimStart());
    }
  }
  if (dataLines.length === 0) {
    return null;
  }

  let parsed;
  try {
    parsed = JSON.parse(dataLines.join("\n"));
  } catch {
    throw new Error("Received malformed event data from the server.");
  }

  if (!parsed || typeof parsed !== "object" || typeof parsed.type !== "string") {
    throw new Error("Received incomplete event data from the server.");
  }
  return parsed;
}

export async function streamResearch(topic, { signal, onEvent }) {
  const response = await fetch(`${API_URL}/api/research`, {
    method: "POST",
    headers: {
        "Content-Type": "application/json",
    },
    body: JSON.stringify({ topic }),
    signal: signal,
   });

  if (!response.ok) {
    let message = `Request failed with status ${response.status}.`;
    try {
      const errorBody = await response.json();
      if (typeof errorBody?.detail === "string") {
        message = errorBody.detail;
      } else if (Array.isArray(errorBody?.detail) && errorBody.detail[0]?.msg) {
        message = errorBody.detail[0].msg;
      }
    } catch {
      // Keep fallback status message when error body is not JSON.
    }
    throw new Error(message);
  }

  if (!response.body) {
    throw new Error("Streaming response body is unavailable.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let receivedTerminalEvent = false;

  const processBuffer = () => {
    let separatorIndex = buffer.indexOf("\n\n");
    while (separatorIndex !== -1) {
      if (signal?.aborted) {
        return;
      }
      const frame = buffer.slice(0, separatorIndex);
      buffer = buffer.slice(separatorIndex + 2);

      const event = parseSseFrame(frame);
      if (event) {
        if (event.type === "complete" || event.type === "error") {
          receivedTerminalEvent = true;
        }
        onEvent(event);
      }

      separatorIndex = buffer.indexOf("\n\n");
    }
  };

  try {
    while (true) {
      if (signal?.aborted) {
        break;
      }
      const { value, done } = await reader.read();
      if (signal?.aborted) {
        break;
      }
      if (done) {
        buffer += decoder.decode();
        buffer = buffer.replace(/\r\n/g, "\n");
        processBuffer();

        if (buffer.trim()) {
          const trailingEvent = parseSseFrame(buffer.trim());
          if (trailingEvent) {
            if (trailingEvent.type === "complete" || trailingEvent.type === "error") {
              receivedTerminalEvent = true;
            }
            onEvent(trailingEvent);
          }
        }
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      buffer = buffer.replace(/\r\n/g, "\n");
      processBuffer();
    }
  } finally {
    reader.releaseLock();
  }

  if (!signal?.aborted && !receivedTerminalEvent) {
    throw new Error("Streaming connection closed unexpectedly.");
  }
}
