import { useIsFetching } from "@tanstack/react-query";

import { useIsSlow } from "../use-is-slow";
import "./wake-notice.css";

/** Explains a long wait, usually the hosted API waking up after a quiet spell. */
export function WakeNotice() {
  const slow = useIsSlow(useIsFetching() > 0, 5000);
  return (
    <p className="wake-notice" role="status" data-visible={slow || undefined}>
      {slow && "Still loading. Cubby can need up to a minute to wake up."}
    </p>
  );
}
