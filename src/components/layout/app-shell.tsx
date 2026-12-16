import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { publicEnv } from "@/env";

export const AppShell = ({
  children,
  standalone = false,
}: {
  children: ReactNode;
  standalone?: boolean;
}) => (
  <div className="min-h-screen">
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:absolute focus:z-90 focus:bg-popover focus:p-3"
    >
      Skip to content
    </a>
    {!standalone && (
      <header className="border-b">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-5">
          <Link
            to="/"
            className="flex items-center gap-2 font-semibold tracking-tight"
          >
            <img alt="" className="size-10 object-contain" src="/logo.svg" />
            {publicEnv.VITE_APP_NAME}
          </Link>
          <nav aria-label="Main navigation" className="flex gap-5 text-sm">
            <Link
              to="/"
              activeOptions={{ exact: true }}
              activeProps={{
                className: "font-semibold text-foreground underline",
              }}
            >
              Home
            </Link>
            <Link
              to="/status"
              activeProps={{
                className: "font-semibold text-foreground underline",
              }}
            >
              Status
            </Link>
          </nav>
        </div>
      </header>
    )}
    <main
      tabIndex={-1}
      id="main-content"
      className={standalone ? undefined : "mx-auto max-w-5xl px-6 py-14"}
    >
      {children}
    </main>
  </div>
);
