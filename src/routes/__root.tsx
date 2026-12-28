import type { QueryClient } from "@tanstack/react-query";
import {
  ClientOnly,
  createRootRouteWithContext,
  HeadContent,
  Outlet,
  Scripts,
  useMatch,
} from "@tanstack/react-router";
import { createIsomorphicFn } from "@tanstack/react-start";
import { lazy, Suspense } from "react";
import type { ReactNode } from "react";

import { AppShell } from "@/components/layout/app-shell";
import { NotFound } from "@/components/layout/not-found";
import { publicEnv } from "@/env";

import "@/styles.css";

const Devtools = createIsomorphicFn()
  .server(() => null)
  .client(() =>
    import.meta.env.DEV
      ? lazy(async () => await import("@/components/layout/devtools.client"))
      : null
  )();

const RootDocument = ({ children }: { children: ReactNode }) => {
  const login = useMatch({ from: "/login", shouldThrow: false });
  const owner = useMatch({ from: "/_owner", shouldThrow: false });
  const libraryShell = Boolean(owner);
  return (
    <html lang="en" className={libraryShell ? "dark scrollbar-none" : "dark"}>
      <head>
        <HeadContent />
      </head>
      <body>
        <AppShell standalone={Boolean(login) || libraryShell}>
          {children}
        </AppShell>
        {Devtools && (
          <ClientOnly>
            <Suspense>
              <Devtools />
            </Suspense>
          </ClientOnly>
        )}
        <Scripts />
      </body>
    </html>
  );
};

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()(
  {
    head: () => ({
      meta: [
        { charSet: "utf-8" },
        {
          name: "viewport",
          // The keyboard shrinks the page, so a dialog keeps its Save above it.
          content:
            "width=device-width, initial-scale=1, interactive-widget=resizes-content",
        },
        { title: publicEnv.VITE_APP_NAME },
      ],
      links: [{ rel: "icon", type: "image/svg+xml", href: "/logo.svg" }],
    }),
    shellComponent: RootDocument,
    component: () => <Outlet />,
    notFoundComponent: () => <NotFound />,
  }
);
