import { ORPCError } from "@orpc/client";
import { matchQuery, noop, useQueryClient } from "@tanstack/react-query";
import type { Query, QueryClient, QueryKey } from "@tanstack/react-query";

import { rpcQuery } from "./query";

interface LibraryWrite {
  // Limits which queries on screen are read again right after the write.
  only?: QueryKey[];
  except?: QueryKey[];
}

const queriesFor = (
  procedure: typeof rpcQuery.items.detail | typeof rpcQuery.items.trashedDetail,
  ids: string[]
) => ids.map((id) => procedure.key({ input: { id } }));

// Titles, Collection paths, counts and states are repeated across Items,
// Collections, Library home and Search, so every write marks all of them
// stale. A kind listed here differs only in what it reads again immediately.
export const libraryWrites = {
  // Runs while the owner types: only what shows the edited Item is read now,
  // lists wait until they are next opened.
  itemAutosave: () => ({
    only: [
      rpcQuery.items.detail.key(),
      rpcQuery.items.listOpen.key(),
      rpcQuery.items.listPinned.key(),
      rpcQuery.search.key(),
    ],
  }),
  guidanceAutosave: () => ({
    only: [rpcQuery.collections.getGuidance.key(), rpcQuery.search.key()],
  }),
  // The page being left would only read a record that is no longer there.
  trash: (ids: string[]) => ({
    except: queriesFor(rpcQuery.items.detail, ids),
  }),
  leaveTrash: (ids: string[]) => ({
    except: queriesFor(rpcQuery.items.trashedDetail, ids),
  }),
  leaveCollection: () => ({ only: [] }),
  // Its target list is on screen until the dialog closes.
  relationship: () => ({ except: [rpcQuery.items.relationshipTargets.key()] }),
} satisfies Record<string, (ids: string[]) => LibraryWrite>;

const matches = (keys: QueryKey[], query: Query) =>
  keys.some((queryKey) => matchQuery({ queryKey }, query));

const inLibrary = (query: Query) =>
  matches(
    [
      rpcQuery.items.key(),
      rpcQuery.collections.key(),
      rpcQuery.library.key(),
      rpcQuery.search.key(),
      rpcQuery.exports.key(),
    ],
    query
  );

const markStaleAfter = async (
  client: QueryClient,
  query: Query,
  read: Promise<unknown> | undefined
) => {
  await read?.catch(noop);
  // Query stores the answer just after its promise settles.
  const stored = Promise.withResolvers<undefined>();
  setTimeout(stored.resolve, 0);
  await stored.promise;
  // A newer read may have replaced this one.
  if (query.promise === undefined || query.promise === read) {
    await client.invalidateQueries({ predicate: (entry) => entry === query });
  }
};

export const useInvalidateLibrary = () => {
  const client = useQueryClient();
  return async ({ only, except = [] }: LibraryWrite = {}) => {
    // A read that began before the write can finish after it, and Query would
    // then take the older answer for a fresh one.
    const running = client
      .getQueryCache()
      .findAll({ predicate: inLibrary, fetchStatus: "fetching" })
      .map((query) => ({ query, read: query.promise }));
    await client.invalidateQueries({
      predicate: inLibrary,
      refetchType: "none",
    });
    for (const { query, read } of running) {
      void markStaleAfter(client, query, read);
    }
    await client.refetchQueries({
      type: "active",
      predicate: (query) =>
        inLibrary(query) &&
        (only === undefined || matches(only, query)) &&
        !matches(except, query),
    });
  };
};

// CONFLICT and NOT_FOUND mean the screen shows an outdated record.
export const useRefreshOutdated = () => {
  const invalidate = useInvalidateLibrary();
  return async (error: unknown) => {
    if (
      error instanceof ORPCError &&
      (error.code === "CONFLICT" || error.code === "NOT_FOUND")
    ) {
      await invalidate();
    }
  };
};
