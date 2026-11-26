import {
  ArrowRight,
  ArrowUp,
  Bookmark,
  FileText,
  FolderOpen,
  Image,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";

import mascot from "../assets/cubby-cabinet.webp";
import { BrandLink } from "../components/BrandLink";
import { ThemeToggle } from "../components/ThemeToggle";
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

  return (
    <div className="landing">
      <header className="landing-header" id="landing-top" tabIndex={-1}>
        <BrandLink />
        <nav className="landing-navigation" aria-label="Landing">
          <a className="landing-explore" href="#cabinet-example">
            See a cabinet
          </a>
          <a className="landing-start" href="#account-access">
            Get started <ArrowRight size={16} aria-hidden="true" />
          </a>
        </nav>
        <ThemeToggle />
      </header>

      <main className="landing-grid">
        <section className="landing-intro" aria-labelledby="landing-title">
          <h1 id="landing-title">
            A private home <span>for what you save.</span>
          </h1>
          <p>
            Cubby keeps photos, links, and notes together in personal cabinets.
            Group things by trip, project, or hobby so you can find them again.
          </p>
        </section>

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
              <h2 id="landing-account-title" ref={accountHeading} tabIndex={-1}>
                {title}
              </h2>
              {children}
            </div>
          </section>
        </div>

        <div className="landing-example" id="cabinet-example" tabIndex={-1}>
          <div className="landing-mascot">
            <img
              src={mascot}
              alt="Cubby, a smiling cabinet"
              decoding="async"
              width={512}
              height={512}
            />
          </div>
          <CabinetPreview />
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
