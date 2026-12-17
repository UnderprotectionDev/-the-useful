import { Link, useRouter } from "@tanstack/react-router";
import { Plus, Search } from "lucide-react";

import { RetryAlert } from "@/components/layout/retry-alert";
import { Button } from "@/components/ui/button";
import { useNewItem } from "@/features/items/public";
import type { AllItemsFilter } from "@/features/items/schemas";

const countFormat = new Intl.NumberFormat("en");

// Kept apart from the All Items view: the route's pending and error states
// load with the route definition, while the view itself is code-split.
export const AllItemsHeader = ({
  total,
  type,
}: {
  total?: number;
  type?: AllItemsFilter;
}) => {
  const newItem = useNewItem();
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pb-4">
      <div className="flex items-baseline gap-3">
        <h1
          id="all-items-title"
          tabIndex={-1}
          className="font-sans text-h2 font-bold"
        >
          All Items
        </h1>
        {total !== undefined && (
          <span className="font-mono text-body text-subtle-foreground">
            {countFormat.format(total)}
          </span>
        )}
      </div>
      <div className="flex w-full items-center gap-2 sm:w-auto">
        <Link
          to="."
          search={(previous) => ({
            ...previous,
            searchModal:
              type === "deprecated"
                ? { includeDeprecated: true, validity: "deprecated" }
                : { itemType: type },
          })}
          className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-sm border border-border-strong px-2.5 font-sans text-body-sm text-subtle-foreground outline-none hover:bg-highlight focus-visible:focus-ring sm:w-70 sm:flex-none"
        >
          <Search aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="truncate">Search titles and descriptions</span>
        </Link>
        <Button
          disabled={newItem === null}
          className="h-8 gap-1.5 px-3 font-semibold"
          onClick={() => newItem?.()}
        >
          <Plus aria-hidden="true" />
          New Item
        </Button>
      </div>
    </header>
  );
};

export const AllItemsLoading = () => (
  <section className="flex flex-col">
    <AllItemsHeader />
    <output className="py-6 font-sans text-body-sm text-muted-foreground">
      Loading Items…
    </output>
  </section>
);

export const AllItemsError = () => {
  const router = useRouter();
  return (
    <section className="flex flex-col gap-4">
      <AllItemsHeader />
      <RetryAlert
        message="Unable to load Items."
        onRetry={() => {
          void router.invalidate();
        }}
      />
    </section>
  );
};
