import { createFileRoute } from "@tanstack/react-router";

import { searchParams } from "@/features/search/params";
import { SearchPage } from "@/features/search/public";

export const Route = createFileRoute("/_owner/search")({
  validateSearch: searchParams,
  component: SearchPage,
});
