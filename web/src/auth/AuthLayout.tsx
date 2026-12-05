import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

import mascot from "../assets/cubby-cabinet.webp";
import { BrandLink } from "../components/BrandLink";
import { CottageArtwork } from "../components/CottageArtwork";
import { ThemeToggle } from "../components/ThemeToggle";

export function AuthLayout({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  useEffect(() => {
    document.title = title + " · Cubby";
  }, [title]);

  return (
    <div className="auth-layout">
      <header className="auth-header">
        <BrandLink />
        <ThemeToggle />
      </header>
      <main className="auth-panel">
        <div className="auth-content">
          <h1 ref={heading} tabIndex={-1}>
            {title}
          </h1>
          {children}
        </div>
        <div className="auth-illustration" aria-hidden="true">
          <CottageArtwork
            className="auth-cottage"
            sizes="(max-width: 767px) 92vw, 430px"
            loading="lazy"
          />
          <img
            className="auth-porch-cubby"
            src={mascot}
            alt=""
            width={512}
            height={512}
            loading="lazy"
          />
        </div>
      </main>
    </div>
  );
}

export function AuthSetupMessage() {
  return (
    <AuthLayout title="Sign-in setup required">
      <p className="auth-note">
        Set the Supabase URL and publishable key in the web app configuration.
      </p>
    </AuthLayout>
  );
}
