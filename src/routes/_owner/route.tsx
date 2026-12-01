import { ORPCError } from "@orpc/client";
import {
  createFileRoute,
  Link,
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
      <nav aria-label="Library navigation" className="text-sm">
        <Link
          to="/inbox"
          activeProps={{ className: "font-semibold text-primary" }}
          className="underline-offset-4 hover:underline"
        >
          Inbox
        </Link>
      </nav>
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
