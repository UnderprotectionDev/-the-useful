import { ORPCError } from "@orpc/client";
import {
  hashKey,
  onlineManager,
  QueryCache,
  QueryClient,
} from "@tanstack/react-query";
import { createRouter, parseSearchWith } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";

import { rpcQuery } from "@/lib/orpc/query";
import { parseUrlValue } from "@/lib/url-text";

import { PageError } from "./components/layout/page-error";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const access = rpcQuery.library.open.queryOptions().queryKey;
  const queryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        // The owner route handles a refusal of its own access query.
        if (
          !(
            error instanceof ORPCError &&
            (error.code === "UNAUTHORIZED" || error.code === "FORBIDDEN")
          ) ||
          query.queryHash === hashKey(access)
        ) {
          return;
        }
        // The session ended after the owner route last checked it. Check again
        // on the next navigation, or now when one is waiting on this query.
        queryClient.removeQueries({ queryKey: access });
        if (typeof window !== "undefined" && router.state.isLoading) {
          void router.invalidate();
        }
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // Offline reads fail at once, so a page shows its Retry instead of
        // loading until the connection returns.
        networkMode: "always",
        refetchOnReconnect: true,
        // Returning to the window offline keeps what is on screen; reconnecting
        // refreshes it.
        refetchOnWindowFocus: () => onlineManager.isOnline(),
      },
      // An offline save fails at once too, so its form keeps the draft editable.
      mutations: { networkMode: "always" },
    },
  });
  const router = createRouter({
    routeTree,
    parseSearch: parseSearchWith(parseUrlValue),
    context: { queryClient },
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
    defaultErrorComponent: PageError,
    scrollRestoration: true,
  });
  setupRouterSsrQueryIntegration({ router, queryClient });
  return router;
};

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
