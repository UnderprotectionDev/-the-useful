import { ORPCError } from "@orpc/client";
import { hashKey, QueryCache, QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";

import { rpcQuery } from "@/lib/orpc/query";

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
    defaultOptions: { queries: { staleTime: 30_000 } },
  });
  const router = createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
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
