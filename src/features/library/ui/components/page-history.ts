import { useSyncExternalStore } from "react";
import { z } from "zod";

const key = "useful-parts.pages";
// Ids of the Collections and Items opened in this session; titles stay on the
// server. `collection` is the Collection that Library offers to continue in.
const storedHistory = z.object({
  open: z.uuid().array(),
  recent: z.uuid().array(),
  last: z.uuid().optional(),
  collection: z.uuid().optional(),
});
const empty = { open: [], recent: [] } satisfies z.infer<typeof storedHistory>;
let pages: z.infer<typeof storedHistory> | undefined;
const listeners = new Set<() => void>();

const snapshot = () => {
  if (pages !== undefined) {
    return pages;
  }
  try {
    const stored = sessionStorage.getItem(key);
    pages =
      stored === null
        ? empty
        : (storedHistory.safeParse(JSON.parse(stored)).data ?? empty);
  } catch {
    pages = empty;
  }
  return pages;
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const store = (next: z.infer<typeof storedHistory>) => {
  pages = next;
  try {
    sessionStorage.setItem(key, JSON.stringify(next));
  } catch {
    // The active tab can still keep this session's history in memory.
  }
  for (const listener of listeners) {
    listener();
  }
};

export const usePageHistory = () =>
  useSyncExternalStore(subscribe, snapshot, () => empty);

export const rememberPage = (id: string, kind: "Collection" | "Item") => {
  const { open, recent, last, collection } = snapshot();
  if (last !== id) {
    store({
      open: open.includes(id) ? open : [...open, id],
      recent: recent.filter((entry) => entry !== id),
      last: id,
      collection: kind === "Collection" ? id : collection,
    });
  }
};

export const closePage = (id: string) => {
  const { open, recent, last, collection } = snapshot();
  const remaining = open.filter((entry) => entry !== id);
  store({
    open: remaining,
    recent: [id, ...recent.filter((entry) => entry !== id)].slice(0, 12),
    last: last === id ? remaining.at(-1) : last,
    collection: collection === id ? undefined : collection,
  });
};

// Adds a page to the open tabs without leaving the current one.
export const openPageInBackground = (id: string) => {
  const history = snapshot();
  if (!history.open.includes(id)) {
    store({
      ...history,
      open: [...history.open, id],
      recent: history.recent.filter((entry) => entry !== id),
    });
  }
};
