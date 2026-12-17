import { useRouter } from "@tanstack/react-router";
import { CircleAlert, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useNewItem } from "@/features/items/public";

// Kept apart from the Inbox view: the route's pending and error states load
// with the route definition, while the view itself is code-split.
export const InboxHeading = ({ count }: { count?: number }) => {
  const newItem = useNewItem();
  return (
    <header className="flex items-end justify-between gap-4 pb-5">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex items-baseline gap-3">
          <h1 tabIndex={-1} className="font-sans text-h1 font-bold tracking-h1">
            Inbox
          </h1>
          {count !== undefined && (
            <span className="font-mono text-body text-subtle-foreground">
              {count}
            </span>
          )}
        </div>
        <p className="font-sans text-body text-muted-foreground">
          Items not in any Collection yet
        </p>
      </div>
      {count !== 0 && (
        <Button
          variant="outline"
          disabled={newItem === null}
          className="h-8 gap-1.5 border-border-strong px-3 font-sans"
          onClick={() => newItem?.()}
        >
          <Plus aria-hidden="true" />
          New Item
        </Button>
      )}
    </header>
  );
};

export const InboxLoadError = ({
  onRetry,
  retrying = false,
}: {
  onRetry: () => void;
  retrying?: boolean;
}) => (
  <section className="flex flex-col">
    <InboxHeading />
    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-divider py-5">
      <div className="flex min-w-0 items-start gap-3" role="alert">
        <CircleAlert
          aria-hidden="true"
          className="mt-0.5 size-5 shrink-0 text-destructive"
        />
        <div className="space-y-1">
          <h2 className="font-semibold">Unable to load Inbox</h2>
          <p className="text-sm text-muted-foreground">
            The list could not be refreshed. Try again to see your Items.
          </p>
        </div>
      </div>
      <Button disabled={retrying} onClick={onRetry} variant="outline">
        {retrying ? "Retrying…" : "Retry"}
      </Button>
    </div>
  </section>
);

export const InboxLoading = () => (
  <section className="flex flex-col">
    <InboxHeading />
    <output className="sr-only">Loading Inbox…</output>
    <div aria-hidden="true" className="flex gap-4 border-t border-divider pt-4">
      <div className="flex w-full flex-col gap-2 lg:w-104">
        <Skeleton className="h-21 w-full motion-reduce:animate-none" />
        <Skeleton className="h-21 w-full motion-reduce:animate-none" />
        <Skeleton className="h-21 w-full motion-reduce:animate-none" />
      </div>
    </div>
  </section>
);

export const InboxError = () => {
  const router = useRouter();
  return (
    <InboxLoadError
      onRetry={() => {
        void router.invalidate();
      }}
    />
  );
};
