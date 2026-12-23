import { ORPCError } from "@orpc/client";
import {
  createFileRoute,
  Outlet,
  redirect,
  useParams,
} from "@tanstack/react-router";

import { useRouteHeadingFocus } from "@/components/layout/route-focus";
import { ItemDragProvider } from "@/features/collections/public";
import { CaptureBoundary } from "@/features/items/public";
import { LibraryTabs } from "@/features/library/ui/components/library-navigation";
import { searchModalParams } from "@/features/search/params";
import { CommandPalette } from "@/features/search/public";
import { rpcQuery } from "@/lib/orpc/query";

const OwnerLayout = () => {
  const { collectionId } = useParams({ strict: false });
  useRouteHeadingFocus();
  return (
    <ItemDragProvider>
      <CaptureBoundary
        collectionId={collectionId}
        libraryShell
        renderToolbar={(captureActions) => (
          <LibraryTabs
            captureActions={captureActions}
            collectionId={collectionId}
            libraryShell
          />
        )}
        renderActions={({ destination, openNewItem }) => (
          <CommandPalette destination={destination} onNewItem={openNewItem} />
        )}
      >
        <Outlet />
      </CaptureBoundary>
    </ItemDragProvider>
  );
};

export const Route = createFileRoute("/_owner")({
  validateSearch: searchModalParams,
  headers: () => ({ "Cache-Control": "private, no-store" }),
  beforeLoad: async ({ search, context, cause }) => {
    try {
      // Every owner RPC checks the session itself. This answer, which decides
      // where to send a visitor, may be as old as any other cached query.
      await context.queryClient.query(rpcQuery.library.open.queryOptions());
    } catch (error) {
      if (error instanceof ORPCError) {
        if (error.code === "FORBIDDEN") {
          redirect({ to: "/login", search: { reason: "denied" }, throw: true });
        }
        if (error.code === "UNAUTHORIZED") {
          redirect({
            to: "/login",
            search:
              error.message === "Session expired" ? { reason: "expired" } : {},
            throw: true,
          });
        }
      }
      // A lost connection between two open pages leaves the shell in place;
      // the next page then shows its own error and Retry.
      if (cause !== "stay" || error instanceof ORPCError) {
        throw error;
      }
    }
    if (search.searchModal !== undefined) {
      redirect({
        to: "/search",
        search: { ...search.searchModal, searchItem: search.searchItem },
        replace: true,
        throw: true,
      });
    }
  },
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient
        .query(rpcQuery.collections.list.queryOptions())
        .catch((error: unknown) => {
          // The shell keeps the Collections it already shows.
          if (
            context.queryClient.getQueryData(
              rpcQuery.collections.list.queryKey()
            ) === undefined
          ) {
            throw error;
          }
        }),
      context.queryClient
        .query(rpcQuery.collections.listPinned.queryOptions())
        .catch(() => null),
      context.queryClient
        .query(rpcQuery.items.listPinned.queryOptions())
        .catch(() => null),
      context.queryClient
        .query(rpcQuery.items.review.count.queryOptions())
        .catch(() => null),
    ]);
  },
  component: OwnerLayout,
});
