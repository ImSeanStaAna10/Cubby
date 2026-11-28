import { ArrowDown, ArrowUpRight, Hand, Sparkle } from "lucide-react";
import { useRef, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";

import cabinetMascot from "../assets/cubby-cabinet.webp";
import type { VerifiedAccount } from "../auth/account-api";
import { DashboardCabinets } from "../cabinets/DashboardCabinets";
import { PageHeader } from "../components/PageHeader";
import { ProfileAvatar } from "../profile/ProfileAvatar";
import { useProfile } from "../profile/use-profile";
import "../profile/profile.css";
import "./dashboard.css";

export function DashboardPage() {
  const account = useOutletContext<VerifiedAccount>();
  const { query } = useProfile();
  const displayName = query.data?.displayName ?? null;
  const avatarUrl = query.data?.avatarUrl ?? null;
  const mascot = useRef<HTMLDivElement>(null);
  const friend = useRef<HTMLDivElement>(null);
  const wavingArm = useRef<HTMLSpanElement>(null);
  const animations = useRef<Animation[]>([]);
  const [waves, setWaves] = useState(0);

  function waveToCubby() {
    setWaves((count) => count + 1);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    animations.current.forEach((animation) => animation.cancel());
    const options = { duration: 640, easing: "ease-out" };
    animations.current = [
      mascot.current?.animate(
        [
          { transform: "none" },
          { transform: "translateY(-12%) rotate(7deg)", offset: 0.36 },
          { transform: "none" },
        ],
        options,
      ),
      friend.current?.animate(
        [
          { transform: "none" },
          { transform: "rotate(-7deg)", offset: 0.36 },
          { transform: "rotate(3deg)", offset: 0.65 },
          { transform: "none" },
        ],
        options,
      ),
      wavingArm.current?.animate(
        [
          { rotate: "0deg" },
          { rotate: "128deg", offset: 0.32 },
          { rotate: "87deg", offset: 0.5 },
          { rotate: "122deg", offset: 0.68 },
          { rotate: "0deg" },
        ],
        options,
      ),
    ].filter((animation) => animation != null);
  }

  return (
    <div className="workshop-page">
      <div className="workshop-banner dashboard-hero">
        <div className="dashboard-intro">
          <PageHeader
            title="Cabinet room"
            description={
              displayName
                ? `Hi, ${displayName}! Welcome back to Cubby.`
                : "Open a cabinet to browse your shelves, or build a new one."
            }
          />
          <a className="dashboard-jump" href="#your-cabinets">
            Your cabinets <ArrowDown size={17} aria-hidden="true" />
          </a>
        </div>
        <aside className="dashboard-nook" aria-label="Cubby and your character">
          <div className="dashboard-scene">
            <div className="dashboard-duo">
              <p className="dashboard-wave-reply" role="status">
                {waves > 0 && <span key={waves}>Cubby waves back!</span>}
              </p>
              <div className="dashboard-scene-cubby" ref={mascot}>
                <img src={cabinetMascot} alt="" width={512} height={512} />
              </div>
              <div
                className="dashboard-friend"
                ref={friend}
                role="img"
                aria-label="Your profile as Cubby's friend"
              >
                <span className="dashboard-friend-head">
                  <ProfileAvatar
                    displayName={displayName}
                    email={account.email}
                    url={avatarUrl}
                  />
                </span>
                <span className="dashboard-friend-body" aria-hidden="true">
                  <span className="dashboard-friend-strap" />
                </span>
                <span
                  className="dashboard-friend-arm"
                  ref={wavingArm}
                  aria-hidden="true"
                />
                <span className="dashboard-friend-feet" aria-hidden="true" />
              </div>
              {waves > 0 && (
                <span
                  className="dashboard-wave-marks"
                  key={waves}
                  aria-hidden="true"
                >
                  <Sparkle size={28} />
                  <Sparkle size={17} />
                </span>
              )}
            </div>
          </div>
          <div className="dashboard-nook-actions">
            <button
              className="dashboard-wave"
              type="button"
              onClick={waveToCubby}
            >
              <Hand size={17} aria-hidden="true" /> Wave to Cubby
            </button>
            <Link className="dashboard-profile-link" to="/settings">
              Edit profile <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </aside>
      </div>
      <DashboardCabinets />
    </div>
  );
}
