import { createFileRoute } from "@tanstack/react-router";

import { searchParams } from "@/features/search/params";
import { SearchPage } from "@/features/search/public";
import { pageHead } from "@/lib/page-title";

export const Route = createFileRoute("/_owner/search")({
  validateSearch: searchParams,
  head: ({ match }) =>
    pageHead(
      match.search.query === "" ? "Search" : `“${match.search.query}” · Search`
    ),
  component: SearchPage,
});
