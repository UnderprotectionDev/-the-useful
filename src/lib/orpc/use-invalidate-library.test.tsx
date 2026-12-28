import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";
import {
  notifyManager,
  QueryClient,
  QueryClientProvider,
  useInfiniteQuery,
} from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";

import type { WorkbenchPosition } from "@/features/items/schemas";

import { cursorPages } from "./pages";
import { rpcQuery } from "./query";
import { libraryWrites, useInvalidateLibrary } from "./use-invalidate-library";

beforeAll(() => {
  GlobalRegistrator.register();
  notifyManager.setNotifyFunction((notify) => {
    act(notify);
  });
});
afterEach(cleanup);
afterAll(async () => {
  notifyManager.setNotifyFunction((notify) => {
    notify();
  });
  await GlobalRegistrator.unregister();
});

test("a write reads every loaded page of an open list again and marks closed ones stale", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const reads: unknown[] = [];
  const next = {
    id: crypto.randomUUID(),
    createdAt: "2026-12-22T10:00:00.123456Z",
  };
  const openList = rpcQuery.items.inbox.infiniteOptions({
    input: (after: WorkbenchPosition | undefined) => ({ after }),
    ...cursorPages,
  });
  const closedLists = [
    rpcQuery.items.archived.infiniteKey({
      input: (page: number) => ({ page }),
      initialPageParam: 0,
    }),
    rpcQuery.items.trashed.infiniteKey({
      input: (page: number) => ({ page, was: "active" as const }),
      initialPageParam: 0,
    }),
    rpcQuery.items.review.list.infiniteKey({
      input: (after: WorkbenchPosition | undefined) => ({ after }),
      initialPageParam: undefined,
    }),
  ];
  const targets = rpcQuery.items.relationshipTargets.infiniteKey({
    input: (page: number) => ({ page, sourceItemId: crypto.randomUUID() }),
    initialPageParam: 0,
  });
  for (const key of [...closedLists, targets]) {
    client.setQueryData(key, { pages: [], pageParams: [] });
  }
  const { result } = renderHook(
    () => ({
      list: useInfiniteQuery({
        queryKey: [...openList.queryKey],
        ...cursorPages,
        queryFn: ({ pageParam }) => {
          reads.push(pageParam);
          return { next: pageParam === undefined ? next : null };
        },
      }),
      invalidate: useInvalidateLibrary(),
    }),
    { wrapper }
  );
  await waitFor(() => {
    expect(result.current.list.hasNextPage).toBe(true);
  });
  await act(async () => {
    await result.current.list.fetchNextPage();
  });
  expect(reads).toEqual([undefined, next]);

  await act(async () => {
    await result.current.invalidate(libraryWrites.relationship());
  });
  expect(reads).toEqual([undefined, next, undefined, next]);
  for (const key of [...closedLists, targets]) {
    expect(client.getQueryState(key)?.isInvalidated).toBe(true);
  }
});

test("a read that began before a write does not pass for a fresh one", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  const { result } = renderHook(() => useInvalidateLibrary(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  const queryKey = rpcQuery.collections.listItems.key();
  const answer = Promise.withResolvers<string>();
  const read = client.query({
    queryKey,
    queryFn: async () => await answer.promise,
  });
  await result.current(libraryWrites.itemAutosave());
  answer.resolve("Old title");
  expect(await read).toBe("Old title");
  await waitFor(() => {
    expect(client.getQueryState(queryKey)?.isInvalidated).toBe(true);
  });
});
