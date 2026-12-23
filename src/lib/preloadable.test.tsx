import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { Suspense } from "react";

import { preloadable } from "./preloadable";

beforeAll(() => {
  GlobalRegistrator.register();
});
afterEach(cleanup);
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const Greeting = ({ name }: { name: string }) => <p>Hello {name}</p>;

test("a view that fails to load offers Retry and then opens with the same props", async () => {
  let online = false;
  const [View] = preloadable(async () => {
    if (!online) {
      throw new Error("Failed to fetch dynamically imported module");
    }
    return await Promise.resolve({ default: Greeting });
  });
  const { findByRole, findByText, getByLabelText } = render(
    <>
      <input aria-label="Draft" defaultValue="Kept" />
      <Suspense fallback={<p>Loading</p>}>
        <View name="Ada" />
      </Suspense>
    </>
  );
  const alert = await findByRole("alert");
  expect(alert.textContent).toContain("Unable to load");
  online = true;
  const retry = await findByRole("button", { name: "Retry" });
  await act(async () => {
    fireEvent.click(retry);
    await Promise.resolve();
  });
  await findByText("Hello Ada");
  expect(getByLabelText("Draft")).toHaveProperty("value", "Kept");
});

test("a preloaded view renders without the loading state", async () => {
  const [View, preload] = preloadable(
    async () => await Promise.resolve({ default: Greeting })
  );
  await preload();
  const { getByText } = render(<View name="Ada" />);
  expect(getByText("Hello Ada")).toBeDefined();
});
