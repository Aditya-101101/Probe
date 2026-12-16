import { useEffect, useState } from "react";

export function useElapsedSeconds(isRunning, startedAt) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (!isRunning || !startedAt) {
      setElapsedSeconds(0);
      return undefined;
    }
    setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRunning, startedAt]);

  return elapsedSeconds;
}
