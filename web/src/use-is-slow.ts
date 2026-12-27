import { useEffect, useState } from "react";

/** Becomes true once work has stayed pending for the given time. */
export function useIsSlow(pending: boolean, delayMs: number) {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => setSlow(true), delayMs);
    return () => {
      window.clearTimeout(timer);
      setSlow(false);
    };
  }, [pending, delayMs]);

  return pending && slow;
}
