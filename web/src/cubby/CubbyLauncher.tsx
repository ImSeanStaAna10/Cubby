import { MessageCircle } from "lucide-react";
import { lazy, Suspense, useRef, useState } from "react";
import cubbyLogo from "../assets/cubby-logo.png";
import "./cubby-launcher.css";

const CubbyChat = lazy(() =>
  import("./CubbyChat").then(({ CubbyChat }) => ({ default: CubbyChat })),
);

export function CubbyLauncher() {
  const button = useRef<HTMLButtonElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        ref={button}
        className="cubby-launcher"
        type="button"
        aria-label="Open Cubby Bot"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setLoaded(true);
          setOpen(true);
        }}
      >
        <span className="cubby-launcher-bubble">Cubby Bot</span>
        <span className="cubby-launcher-mascot">
          <img src={cubbyLogo} alt="" width={96} height={96} />
          <span className="cubby-launcher-chat-icon" aria-hidden="true">
            <MessageCircle size={12} />
          </span>
        </span>
      </button>
      {loaded && (
        <Suspense
          fallback={
            open ? (
              <span className="cubby-loading" role="status">
                Opening Cubby Bot…
              </span>
            ) : null
          }
        >
          <CubbyChat
            open={open}
            onClose={(restoreFocus = true) => {
              setOpen(false);
              if (restoreFocus)
                requestAnimationFrame(() => button.current?.focus());
            }}
          />
        </Suspense>
      )}
    </>
  );
}
