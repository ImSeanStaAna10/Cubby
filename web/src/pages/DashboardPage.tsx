import {
  Archive,
  ArrowUpRight,
  Bookmark,
  Clock3,
  Hand,
  Sparkle,
} from "lucide-react";
import { useRef, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";

import cabinetMascot from "../assets/cubby-cabinet.webp";
import type { VerifiedAccount } from "../auth/account-api";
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
          { transform: "translateY(-10%) rotate(-6deg)", offset: 0.36 },
          { transform: "none" },
        ],
        options,
      ),
      friend.current?.animate(
        [
          { transform: "none" },
          { transform: "rotate(9deg)", offset: 0.26 },
          { transform: "rotate(-4deg)", offset: 0.58 },
          { transform: "none" },
        ],
        options,
      ),
    ].filter((animation) => animation != null);
  }

  return (
    <div className="dashboard-page">
      <PageHeader
        title="Dashboard"
        description={
          displayName
            ? "Hi, " + displayName + "! Welcome back to Cubby."
            : "A little place for everything you want to keep."
        }
      />

      <section className="dashboard-welcome" aria-labelledby="welcome-heading">
        <div className="dashboard-welcome-copy">
          <h2 id="welcome-heading">Make Cubby yours.</h2>
          <p>
            {displayName || avatarUrl
              ? "Update your display name or photo anytime."
              : "Add your name and a photo to personalize your Dashboard."}
          </p>
          <div className="dashboard-welcome-actions">
            <Link className="dashboard-profile-link" to="/settings">
              Edit profile <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
            <button
              className="dashboard-wave"
              type="button"
              onClick={waveToCubby}
            >
              <Hand size={17} aria-hidden="true" /> Wave to Cubby
            </button>
          </div>
          <p className="dashboard-wave-reply" aria-live="polite">
            {waves > 0 && <span key={waves}>Cubby waves back!</span>}
          </p>
        </div>

        <div className="dashboard-scene">
          <div className="dashboard-scene-cubby mascot-frame" ref={mascot}>
            <img
              src={cabinetMascot}
              alt=""
              width={512}
              height={512}
              fetchPriority="high"
            />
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
      </section>

      <div className="dashboard-panels">
        <section
          className="content-panel dashboard-empty-card"
          aria-labelledby="cabinet-heading"
        >
          <div className="panel-heading">
            <span
              className="section-icon dashboard-cabinet-icon"
              aria-hidden="true"
            >
              <Archive size={22} />
            </span>
            <h2 id="cabinet-heading">Your cabinets</h2>
          </div>
          <div className="dashboard-empty-content">
            <strong>No cabinets yet</strong>
            <p>Cabinets give your photos, bookmarks, and notes a home.</p>
          </div>
        </section>

        <section
          className="content-panel dashboard-empty-card"
          aria-labelledby="recent-heading"
        >
          <div className="panel-heading">
            <span className="section-icon" aria-hidden="true">
              <Clock3 size={22} />
            </span>
            <h2 id="recent-heading">Recent entries</h2>
          </div>
          <div className="dashboard-empty-content">
            <strong>
              <Bookmark size={16} aria-hidden="true" /> Nothing saved yet
            </strong>
            <p>Your saved items will appear here.</p>
          </div>
        </section>
      </div>
    </div>
  );
}
