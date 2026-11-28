import { Hand } from "lucide-react";
import { useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import cubbyLogo from "../assets/cubby-logo.png";
import type { VerifiedAccount } from "../auth/account-api";
import { ProfileAvatar } from "../profile/ProfileAvatar";
import { useProfile } from "../profile/use-profile";
import "../profile/profile.css";

export function CabinetCompanions() {
  const { email } = useOutletContext<VerifiedAccount>();
  const { query } = useProfile();
  const cubby = useRef<HTMLImageElement>(null);
  const portrait = useRef<HTMLSpanElement>(null);
  const [waves, setWaves] = useState(0);

  function wave() {
    setWaves((count) => count + 1);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    for (const sticker of [portrait.current, cubby.current]) {
      sticker?.getAnimations().forEach((animation) => animation.cancel());
      sticker?.animate(
        [
          { transform: "none" },
          { transform: "translateY(-5px) rotate(-9deg)", offset: 0.38 },
          { transform: "rotate(5deg)", offset: 0.65 },
          { transform: "none" },
        ],
        {
          duration: 430,
          delay: sticker === cubby.current ? 105 : 0,
          easing: "ease-out",
        },
      );
    }
  }

  return (
    <div className="cabinet-companions">
      <button
        className="cabinet-wave"
        type="button"
        aria-label="Wave to Cubby"
        onClick={wave}
      >
        <span className="cabinet-wave-portrait" ref={portrait}>
          <ProfileAvatar
            displayName={query.data?.displayName ?? null}
            email={email}
            url={query.data?.avatarUrl ?? null}
          />
        </span>
        <img src={cubbyLogo} alt="" width={96} height={96} ref={cubby} />
        <span className="cabinet-wave-label" aria-hidden="true">
          <Hand size={15} /> <span>Wave to Cubby</span>
        </span>
      </button>
      <p className="cabinet-wave-reply" role="status">
        {waves > 0 && <span key={waves}>Cubby waves back!</span>}
      </p>
    </div>
  );
}
