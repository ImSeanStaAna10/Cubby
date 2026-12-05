import {
  ArrowRight,
  ArrowUp,
  Bookmark,
  FileText,
  FolderOpen,
  Hand,
  Image,
  KeyRound,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";

import mascot from "../assets/cubby-cabinet.webp";
import workshop from "../assets/cubby-workshop.webp";
import { BrandLink } from "../components/BrandLink";
import { CottageArtwork } from "../components/CottageArtwork";
import { ThemeToggle } from "../components/ThemeToggle";
import { ShelfGame } from "./ShelfGame";
import "./landing.css";

export type AccountMode = "login" | "signup";

const tabs = [
  { mode: "login", label: "Log in", to: "/login" },
  { mode: "signup", label: "Sign up", to: "/signup" },
] as const;

const exampleItems = [
  {
    title: "Trail photos",
    type: "Photo",
    tone: "photo",
    icon: Image,
    detail: "Photos from the ridge, saved together for the next hike.",
  },
  {
    title: "Cabin guide",
    type: "Bookmark",
    tone: "link",
    icon: Bookmark,
    detail: "A link to the check-in instructions for Saturday.",
  },
  {
    title: "Packing list",
    type: "Note",
    tone: "note",
    icon: FileText,
    detail: "A note to remember the rain jacket and extra socks.",
  },
] as const;

function CabinetPreview() {
  const [selected, setSelected] = useState<(typeof exampleItems)[number]>(
    exampleItems[0],
  );

  return (
    <section className="landing-preview" aria-labelledby="example-title">
      <div className="landing-preview-header">
        <div className="landing-preview-icon">
          <FolderOpen size={21} aria-hidden="true" />
        </div>
        <div>
          <p>Example cabinet</p>
          <h2 id="example-title">Weekend ideas</h2>
        </div>
      </div>

      <ul className="landing-preview-items">
        {exampleItems.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.title}>
              <button
                type="button"
                aria-pressed={item === selected}
                aria-controls="example-item-description"
                onClick={() => setSelected(item)}
              >
                <span className={"landing-item-icon landing-item-" + item.tone}>
                  <Icon size={17} aria-hidden="true" />
                </span>
                <span className="landing-item-copy">
                  <strong>{item.title}</strong>
                  <span>{item.type}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p
        className="landing-item-detail"
        id="example-item-description"
        aria-live="polite"
      >
        {selected.detail}
      </p>
    </section>
  );
}

function LandingPorch({ deferArtwork }: { deferArtwork: boolean }) {
  const [knocks, setKnocks] = useState(0);
  const character = useRef<HTMLImageElement>(null);
  const greetingMotion = useRef<Animation>(null);

  function knock() {
    setKnocks((count) => count + 1);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    greetingMotion.current?.cancel();
    greetingMotion.current =
      character.current?.animate(
        [
          { transform: "none" },
          { transform: "translateY(-14%) rotate(-8deg)", offset: 0.38 },
          { transform: "none" },
        ],
        { duration: 540, easing: "ease-out" },
      ) ?? null;
  }

  return (
    <div className="landing-porch">
      <CottageArtwork
        className="landing-cottage"
        sizes="(max-width: 880px) min(95vw, 560px), (max-width: 1280px) 54vw, 680px"
        loading={deferArtwork ? "lazy" : "eager"}
      />
      <button className="landing-knock" type="button" onClick={knock}>
        <Hand size={17} aria-hidden="true" /> Knock
        <span className="sr-only"> on Cubby’s door</span>
      </button>
      <div className="landing-mascot">
        <img
          ref={character}
          src={mascot}
          alt="Cubby, a smiling cabinet"
          decoding="async"
          width={512}
          height={512}
        />
        <p className="landing-greeting" role="status">
          {knocks > 0 && <span key={knocks}>Come on in!</span>}
        </p>
      </div>
    </div>
  );
}

export function LandingLayout({
  mode,
  title,
  children,
}: {
  mode: AccountMode;
  title: string;
  children?: ReactNode;
}) {
  const location = useLocation();
  const accountHeading = useRef<HTMLHeadingElement>(null);
  const focusAccount = location.state?.focusAccount === true;

  useEffect(() => {
    if (focusAccount) accountHeading.current?.focus();
  }, [focusAccount, location.key]);

  useEffect(() => {
    document.title = location.pathname === "/" ? "Cubby" : title + " · Cubby";
  }, [location.pathname, title]);

  const accountFirst = location.pathname !== "/";
  const AccountHeading = accountFirst ? "h1" : "h2";
  const IntroHeading = accountFirst ? "h2" : "h1";
  const intro = (
    <section className="landing-intro" aria-labelledby="landing-title">
      <div className="landing-intro-copy">
        <IntroHeading className="landing-title" id="landing-title">
          A private home <span>for what you save.</span>
        </IntroHeading>
        <p>
          Cubby keeps photos, links, and notes together in personal cabinets.
          Group things by trip, project, or hobby so you can find them again.
        </p>
      </div>
      <LandingPorch deferArtwork={accountFirst} />
    </section>
  );
  const account = (
    <div className="landing-account-scene">
      <section
        className="landing-account"
        id="account-access"
        aria-labelledby="landing-account-title"
        tabIndex={-1}
      >
        <nav className="landing-tabs" aria-label="Account access">
          {tabs.map((tab) => (
            <Link
              key={tab.mode}
              to={tab.to}
              state={{ from: location.state?.from, focusAccount: true }}
              aria-current={mode === tab.mode ? "page" : undefined}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
        <div className="landing-account-body">
          <div className="landing-account-title">
            <span className="landing-account-key" aria-hidden="true">
              <KeyRound size={22} />
            </span>
            <AccountHeading
              id="landing-account-title"
              ref={accountHeading}
              tabIndex={-1}
            >
              {title}
            </AccountHeading>
          </div>
          {children}
        </div>
      </section>
    </div>
  );

  return (
    <div className="landing">
      <header className="landing-header" id="landing-top" tabIndex={-1}>
        <BrandLink />
        <nav className="landing-navigation" aria-label="Landing">
          <a className="landing-explore" href="#cabinet-example">
            See a cabinet
          </a>
          <a className="landing-explore" href="#shelf-game">
            Mini game
          </a>
          <a className="landing-start" href="#account-access">
            Get started <ArrowRight size={16} aria-hidden="true" />
          </a>
        </nav>
        <ThemeToggle />
      </header>

      <main className="landing-grid">
        <div className="landing-welcome" data-account-first={accountFirst}>
          {accountFirst ? (
            <>
              {account}
              {intro}
            </>
          ) : (
            <>
              {intro}
              {account}
            </>
          )}
        </div>

        <div className="landing-extras">
          <div className="landing-example" id="cabinet-example" tabIndex={-1}>
            <div className="landing-example-art" aria-hidden="true">
              <img
                className="landing-example-scene"
                src={workshop}
                alt=""
                width={1152}
                height={768}
                loading="lazy"
                decoding="async"
              />
              <img
                className="landing-example-cubby"
                src={mascot}
                alt=""
                width={512}
                height={512}
                loading="lazy"
                decoding="async"
              />
            </div>
            <CabinetPreview />
          </div>
          <ShelfGame />
        </div>
      </main>

      <footer className="landing-footer">
        <p>
          <strong>Cubby</strong>
          <span>A little place for everything.</span>
        </p>
        <a href="#landing-top">
          Back to top <ArrowUp size={15} aria-hidden="true" />
        </a>
      </footer>
    </div>
  );
}
