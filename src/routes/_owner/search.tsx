import { createFileRoute, redirect } from "@tanstack/react-router";

import { searchParams } from "@/features/search/params";

// Keep existing search URLs usable while the owner layout presents Search
// over the Library instead of replacing the current screen.
export const Route = createFileRoute("/_owner/search")({
  validateSearch: searchParams,
  beforeLoad: ({ search: { searchModal, ...legacy } }) => {
    redirect({
      to: "/",
      search: { searchModal: searchModal ?? legacy },
      replace: true,
      throw: true,
    });
  },
});
