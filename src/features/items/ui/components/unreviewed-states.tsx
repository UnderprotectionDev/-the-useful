import { useRouter } from "@tanstack/react-router";
import { CircleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export const unreviewedTitle = "Unreviewed agent items";

// Kept apart from the view: the route's pending and error states load with
// the route definition, while the view itself is code-split (Paper 15.1).
export const UnreviewedHeading = ({ count }: { count?: number }) => (
  <header className="flex flex-col gap-1 pb-6">
    <div className="flex items-baseline gap-3">
      <h1 tabIndex={-1} className="font-sans text-h1 font-bold tracking-h1">
        {unreviewedTitle}
      </h1>
      {count !== undefined && (
        <span className="font-mono text-body text-subtle-foreground">
          {count}
        </span>
      )}
    </div>
    <p className="font-sans text-body text-muted-foreground">
      Raw Items your agents added, across the Inbox and every Collection.
      Reviewed Items leave this list.
    </p>
  </header>
);

export const UnreviewedLoadError = ({
  onRetry,
  retrying = false,
}: {
  onRetry: () => void;
  retrying?: boolean;
}) => (
  <section aria-label={unreviewedTitle} className="flex flex-col">
    <UnreviewedHeading />
    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-divider py-5">
      <div className="flex min-w-0 items-start gap-3" role="alert">
        <CircleAlert
          aria-hidden="true"
          className="mt-0.5 size-5 shrink-0 text-destructive"
        />
        <div className="space-y-1">
          <h2 className="font-semibold">
            Unable to load unreviewed agent items
          </h2>
          <p className="text-sm text-muted-foreground">
            The list could not be refreshed. Try again to see what your agents
            added.
          </p>
        </div>
      </div>
      <Button disabled={retrying} onClick={onRetry} variant="outline">
        {retrying ? "Retrying…" : "Retry"}
      </Button>
    </div>
  </section>
);

export const UnreviewedLoading = () => (
  <section aria-label={unreviewedTitle} className="flex flex-col">
    <UnreviewedHeading />
    <output className="sr-only">Loading unreviewed agent items…</output>
    <div aria-hidden="true" className="flex gap-4 border-t border-divider pt-4">
      <div className="flex w-full flex-col gap-2 lg:w-104">
        <Skeleton className="h-21 w-full motion-reduce:animate-none" />
        <Skeleton className="h-21 w-full motion-reduce:animate-none" />
        <Skeleton className="h-21 w-full motion-reduce:animate-none" />
      </div>
    </div>
  </section>
);

export const UnreviewedItemsError = () => {
  const router = useRouter();
  return (
    <UnreviewedLoadError
      onRetry={() => {
        void router.invalidate();
      }}
    />
  );
};
