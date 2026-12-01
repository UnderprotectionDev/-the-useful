import { ORPCError } from "@orpc/client";
import {
  createFileRoute,
  Outlet,
  redirect,
  useParams,
} from "@tanstack/react-router";

import {
  InboxLink,
  LibraryTabs,
  useLibraryTabs,
} from "@/components/layout/library-navigation";
import { CaptureBoundary } from "@/features/items/public";
import { rpc } from "@/lib/orpc/client";
import { rpcQuery } from "@/lib/orpc/query";

const OwnerLayout = () => {
  const { collectionId } = useParams({ strict: false });
  const showTabs = useLibraryTabs();
  return (
    <CaptureBoundary
      collectionId={collectionId}
      toolbar={showTabs ? <LibraryTabs /> : undefined}
    >
      {!showTabs && <InboxLink />}
      <Outlet />
    </CaptureBoundary>
  );
};

export const Route = createFileRoute("/_owner")({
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
    await context.queryClient.query(rpcQuery.collections.list.queryOptions());
  },
  component: OwnerLayout,
});
