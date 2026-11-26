import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

import mascot from "../assets/cubby-cabinet.webp";
import { BrandLink } from "../components/BrandLink";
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
        <div className="auth-illustration" aria-hidden="true">
          <div className="mascot-frame">
            <img src={mascot} alt="" width={384} height={384} />
          </div>
        </div>
        <div className="auth-content">
          <h1 ref={heading} tabIndex={-1}>
            {title}
          </h1>
          {children}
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
