import { useCallback, useEffect, useState } from "react";
import { checkHealth } from "../api.js";

export function useBackendHealth() {
  const [backendStatus, setBackendStatus] = useState("checking");

  const verify = useCallback((signal) => {
    setBackendStatus("checking");
    return checkHealth(signal)
      .then(() => {
        setBackendStatus("connected");
      })
      .catch((err) => {
        if (err.name !== "AbortError") {
          setBackendStatus("disconnected");
        }
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    verify(controller.signal);
    return () => {
      controller.abort();
    };
  }, [verify]);

  return { backendStatus, setBackendStatus, verify };
}
