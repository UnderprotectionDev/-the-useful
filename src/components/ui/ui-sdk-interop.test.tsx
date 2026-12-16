import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  createToggleGroupController,
  Toggle,
  ToggleGroup,
} from "@ui-sdk/react/toggle";
import type { IOptionalBrowserSettings } from "happy-dom";

import { Button } from "./button";

beforeAll(() => {
  const settings: IOptionalBrowserSettings = {
    enableJavaScriptEvaluation: false,
  };
  GlobalRegistrator.register({ settings });
});
afterEach(cleanup);
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

test("ui-sdk toggle group and Base UI button share keyboard focus", async () => {
  const user = userEvent.setup({ document });
  const controller = createToggleGroupController();
  const view = render(
    <>
      <ToggleGroup
        aria-label="Example selection"
        controller={controller}
        defaultValue={["first"]}
        deselectable={false}
      >
        <Toggle value="first">First</Toggle>
        <Toggle value="second">Second</Toggle>
      </ToggleGroup>
      <Button
        onClick={() => {
          controller.setValue(["first"]);
        }}
      >
        Reset
      </Button>
    </>
  );
  const first = view.getByRole("button", { name: "First" });
  const second = view.getByRole("button", { name: "Second" });
  const reset = view.getByRole("button", { name: "Reset" });

  await user.tab();
  expect(document.activeElement).toBe(first);
  expect(first.getAttribute("aria-pressed")).toBe("true");

  await user.keyboard("{ArrowRight}");
  expect(document.activeElement).toBe(second);
  await user.keyboard(" ");
  expect(controller.getValue()).toStrictEqual(["second"]);
  expect(first.getAttribute("aria-pressed")).toBe("false");
  expect(second.getAttribute("aria-pressed")).toBe("true");

  await user.tab();
  expect(document.activeElement).toBe(reset);
  await user.keyboard("{Enter}");
  expect(controller.getValue()).toStrictEqual(["first"]);
  expect(first.getAttribute("aria-pressed")).toBe("true");
  expect(second.getAttribute("aria-pressed")).toBe("false");
});
