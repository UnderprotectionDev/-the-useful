import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

import { RetryAlert } from "./retry-alert";

const countFormat = new Intl.NumberFormat("en");

// Loads the next page as the footer nears the viewport.
export const LoadMore = ({
  shown,
  total,
  reached = false,
  countAtEnd = false,
  query: {
    data,
    hasNextPage,
    isFetching,
    isFetchingNextPage,
    isFetchNextPageError,
    fetchNextPage,
  },
}: {
  shown: number;
  total: number;
  // The keyboard is on the last loaded row, wherever the page is scrolled.
  reached?: boolean;
  // Keeps the count on screen once every Item is listed. Otherwise the last
  // page is only announced.
  countAtEnd?: boolean;
  query: {
    data: { pages: unknown[] } | undefined;
    hasNextPage: boolean;
    isFetching: boolean;
    isFetchingNextPage: boolean;
    isFetchNextPageError: boolean;
    fetchNextPage: () => Promise<unknown>;
  };
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const retried = useRef(false);
  // Asking during a refresh would cancel it and keep the outdated pages.
  // A failed page waits for Retry instead of being asked for again and again.
  const ready = hasNextPage && !isFetching && !isFetchNextPageError;
  useEffect(() => {
    const node = ref.current;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting === true) {
          void fetchNextPage();
        }
      },
      // The scroll margin covers lists that scroll inside a panel or dialog.
      { rootMargin: "400px 0px", scrollMargin: "400px 0px" }
    );
    if (ready && reached) {
      void fetchNextPage();
    } else if (node && ready) {
      observer.observe(node);
    }
    return () => {
      observer.disconnect();
    };
  }, [ready, reached, fetchNextPage]);
  // Retry leaves with its alert once the page arrives; the keyboard moves to the
  // count instead of the top of the page.
  useEffect(() => {
    if (!isFetchNextPageError && retried.current) {
      retried.current = false;
      if (document.activeElement === document.body) {
        ref.current?.focus({ preventScroll: true });
      }
    }
  }, [isFetchNextPageError]);
  if (isFetchNextPageError) {
    return (
      <div className="shrink-0 border-t border-divider py-3 font-sans text-body-sm">
        <RetryAlert
          message="Unable to load more Items. Try again."
          pending={isFetching}
          onRetry={() => {
            retried.current = true;
            void fetchNextPage();
          }}
        />
      </div>
    );
  }
  if (!hasNextPage && !countAtEnd && (data?.pages.length ?? 0) < 2) {
    return null;
  }
  return (
    <div
      ref={ref}
      tabIndex={-1}
      className={cn(
        "flex h-14 shrink-0 items-center justify-center border-t border-divider font-mono text-xs leading-4 text-subtle-foreground outline-none focus-visible:focus-ring",
        !hasNextPage && !countAtEnd && "sr-only"
      )}
    >
      <output>
        {isFetchingNextPage
          ? "Loading more Items…"
          : `Showing ${countFormat.format(shown)} of ${countFormat.format(total)}${hasNextPage ? " · loads as you scroll" : ""}`}
      </output>
    </div>
  );
};
