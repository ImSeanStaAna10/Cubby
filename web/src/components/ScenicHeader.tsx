import type { ReactNode } from "react";

export function ScenicHeader({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  return (
    <header className="scenic-header">
      <div className={`scenic-header-body ${className}`}>{children}</div>
    </header>
  );
}
