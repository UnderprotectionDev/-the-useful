import { afterAll, afterEach, beforeAll, expect, mock, test } from "bun:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, fireEvent, render } from "@testing-library/react";

import { LoadMore } from "./load-more";

beforeAll(() => {
  GlobalRegistrator.register();
});
afterEach(cleanup);
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const list = (pages: number, query: object = {}) => ({
  data: { pages: Array.from({ length: pages }) },
  hasNextPage: true,
  isFetching: false,
  isFetchingNextPage: false,
  isFetchNextPageError: false,
  fetchNextPage: mock(async () => {
    await Promise.resolve();
  }),
  ...query,
});

test("the final count stays announced after the last page loads", () => {
  const view = render(<LoadMore shown={24} total={30} query={list(1)} />);
  const status = view.getByRole("status");
  expect(status.textContent).toContain("Showing 24 of 30");
  view.rerender(
    <LoadMore shown={30} total={30} query={list(2, { hasNextPage: false })} />
  );
  expect(view.getByRole("status")).toBe(status);
  expect(status.textContent).toBe("Showing 30 of 30");
});

test("a list that fits one page has no count to announce", () => {
  const view = render(
    <LoadMore shown={3} total={3} query={list(1, { hasNextPage: false })} />
  );
  expect(view.queryByRole("status")).toBeNull();
});

test("Retry keeps the keyboard until the page arrives, then moves it to the count", () => {
  const failed = list(1, { isFetchNextPageError: true });
  const view = render(<LoadMore shown={24} total={48} query={failed} />);
  const retry = view.getByRole("button", { name: "Retry" });
  retry.focus();
  fireEvent.click(retry);
  expect(failed.fetchNextPage).toHaveBeenCalledTimes(1);
  view.rerender(
    <LoadMore
      shown={24}
      total={48}
      query={{ ...failed, isFetching: true, isFetchingNextPage: true }}
    />
  );
  expect(document.activeElement).toBe(retry);
  view.rerender(<LoadMore shown={48} total={48} query={list(2)} />);
  expect(document.activeElement?.textContent).toContain("Showing 48 of 48");
});
