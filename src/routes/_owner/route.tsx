import { ORPCError } from "@orpc/client";
import {
  createFileRoute,
  Outlet,
  redirect,
  useParams,
} from "@tanstack/react-router";

import { useRouteHeadingFocus } from "@/components/layout/route-focus";
import { CaptureBoundary } from "@/features/items/public";
import { LibraryTabs } from "@/features/library/ui/components/library-navigation";
import { searchModalParams } from "@/features/search/params";
import { CommandPalette, SearchBoundary } from "@/features/search/public";
import { rpc } from "@/lib/orpc/client";
import { rpcQuery } from "@/lib/orpc/query";

const OwnerLayout = () => {
  const { collectionId } = useParams({ strict: false });
  useRouteHeadingFocus();
  return (
    <SearchBoundary>
      <CaptureBoundary
        collectionId={collectionId}
        toolbar={<LibraryTabs />}
        renderActions={({ destination, openNewItem }) => (
          <CommandPalette destination={destination} onNewItem={openNewItem} />
        )}
      >
        <Outlet />
      </CaptureBoundary>
    </SearchBoundary>
  );
};

export const Route = createFileRoute("/_owner")({
  validateSearch: searchModalParams,
  headers: () => ({ "Cache-Control": "private, no-store" }),
  beforeLoad: async () => {
    try {
      await rpc.library.open();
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
      throw error;
    }
  },
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.query(rpcQuery.collections.list.queryOptions()),
      context.queryClient
        .query(rpcQuery.items.review.count.queryOptions())
        .catch(() => null),
    ]);
  },
  component: OwnerLayout,
});
