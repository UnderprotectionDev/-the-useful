import { ORPCError } from "@orpc/client";
import {
  createFileRoute,
  Outlet,
  redirect,
  useParams,
} from "@tanstack/react-router";

import { CaptureBoundary } from "@/features/items/public";
import { rpc } from "@/lib/orpc/client";

const OwnerLayout = () => {
  const { collectionId } = useParams({ strict: false });
  return (
    <CaptureBoundary collectionId={collectionId}>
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
  component: OwnerLayout,
});
