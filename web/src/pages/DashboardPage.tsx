import {
  ArrowDown,
  ArrowUpRight,
  BookOpen,
  DoorOpen,
  Hand,
  Search,
  Sparkle,
} from "lucide-react";
import { useRef, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";

import { DashboardAnalytics } from "../analytics/DashboardAnalytics";
import cabinetMascot from "../assets/cubby-cabinet.webp";
import cottage from "../assets/cubby-cottage.webp";
import cottageMobile from "../assets/cubby-cottage-mobile.webp";
import cottageNight from "../assets/cubby-cottage-night.webp";
import cottageNightMobile from "../assets/cubby-cottage-night-mobile.webp";
import type { VerifiedAccount } from "../auth/account-api";
import { DashboardCabinets } from "../cabinets/DashboardCabinets";
import { PageHeader } from "../components/PageHeader";
import { ProfileAvatar } from "../profile/ProfileAvatar";
import { useProfile } from "../profile/use-profile";
import { useTheme } from "../theme/theme-context";
import "../profile/profile.css";
import "./dashboard.css";

const cottageArt = {
  light: { desktop: cottage, mobile: cottageMobile },
  dark: { desktop: cottageNight, mobile: cottageNightMobile },
};

export function DashboardPage() {
  const account = useOutletContext<VerifiedAccount>();
  const { theme } = useTheme();
  const { desktop, mobile } = cottageArt[theme];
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
      <div className="dashboard-hero">
        <aside className="dashboard-nook" aria-label="Cubby and your character">
          <div className="dashboard-scene">
            <img
              className="dashboard-cottage"
              src={desktop}
              srcSet={mobile + " 640w, " + desktop + " 1080w"}
              sizes="(max-width: 767px) 100vw, (max-width: 1280px) 62vw, 780px"
              alt=""
              width={1080}
              height={720}
              fetchPriority="high"
            />
            <a className="dashboard-door" href="#your-cabinets">
              <span className="dashboard-door-mark" aria-hidden="true">
                <DoorOpen size={17} />
              </span>
              Your cabinets
            </a>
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
        <div className="dashboard-intro">
          <PageHeader
            title="Cabinet room"
            description={
              displayName
                ? `Hi, ${displayName}! Welcome back to Cubby.`
                : "Open the front door to visit your cabinets."
            }
          />
          <nav
            className="dashboard-wayfinding"
            aria-label="Cabinet room shortcuts"
          >
            <Link to="/search">
              <span className="dashboard-sign-icon" aria-hidden="true">
                <Search size={18} />
              </span>
              Search collection
              <ArrowUpRight
                className="dashboard-sign-arrow"
                size={17}
                aria-hidden="true"
              />
            </Link>
            <a href="#collection-overview">
              <span className="dashboard-sign-icon" aria-hidden="true">
                <BookOpen size={18} />
              </span>
              Collection overview
              <ArrowDown
                className="dashboard-sign-arrow"
                size={17}
                aria-hidden="true"
              />
            </a>
          </nav>
        </div>
      </div>
      <DashboardCabinets />
      <DashboardAnalytics />
    </div>
  );
}
