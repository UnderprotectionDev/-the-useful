// Zero-based page contract shared by the paged Item lists.
export const zeroBasedPages = {
  initialPageParam: 0,
  getNextPageParam: (last: { hasNext: boolean }, pages: unknown[]) =>
    last.hasNext ? pages.length : undefined,
};

// For lists whose Items leave while they are read: each page names where the
// next one starts.
export const cursorPages = {
  initialPageParam: undefined,
  getNextPageParam: <Position>(last: { next: Position | null }) =>
    last.next ?? undefined,
};
