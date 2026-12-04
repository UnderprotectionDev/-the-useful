import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";

import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import type { IOptionalBrowserSettings } from "happy-dom";

import { Toaster, toast, useToastManager } from "./toast";

beforeAll(() => {
  const settings: IOptionalBrowserSettings = {
    enableJavaScriptEvaluation: false,
  };
  GlobalRegistrator.register({ settings });
});
afterEach(() => {
  act(() => {
    toast.close();
  });
  cleanup();
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const Lifetimes = () => {
  const { toasts } = useToastManager();
  return (
    <ul>
      {toasts.map((item) => (
        <li key={item.id} data-testid={item.id}>
          {String(item.timeout)}
        </li>
      ))}
    </ul>
  );
};

const timeouts = (view: ReturnType<typeof render>) =>
  view.getAllByRole("listitem").map((item) => item.textContent);

const renderToaster = () =>
  render(
    <Toaster>
      <Lifetimes />
    </Toaster>
  );

test("error toasts persist whichever API reports the error", async () => {
  const view = renderToaster();
  act(() => {
    toast.add({ title: "added", type: "error" });
    const id = toast.add({ title: "updated" });
    toast.update(id, { type: "error" });
  });
  await act(async () => {
    await toast
      .promise(Promise.reject(new Error("offline")), {
        loading: { title: "promised" },
        success: { title: "promised" },
        error: { title: "promised" },
      })
      .catch(() => null);
  });
  await waitFor(() => {
    expect(timeouts(view)).toEqual(["0", "0", "0"]);
  });
});

test("toasts with an action stay 8s and plain ones keep the default", async () => {
  const view = renderToaster();
  act(() => {
    toast.add({ title: "action", actionProps: { children: "Open Item" } });
    toast.add({ title: "plain" });
  });
  // Newest first: plain, then the toast with an action.
  await waitFor(() => {
    expect(timeouts(view)).toEqual(["undefined", "8000"]);
  });
});

test("the lifetime follows the toast when it changes kind", async () => {
  const view = renderToaster();
  let failed = "";
  let undo = "";
  act(() => {
    failed = toast.add({ title: "Could not move", type: "error" });
    undo = toast.add({
      title: "Moved to Trash",
      actionProps: { children: "Undo" },
    });
  });
  await waitFor(() => {
    expect(timeouts(view)).toEqual(["8000", "0"]);
  });
  act(() => {
    toast.update(failed, {
      type: "success",
      title: "Moved to Trash",
      actionProps: { children: "Undo" },
    });
    toast.update(undo, { title: "Restored", actionProps: undefined });
  });
  await waitFor(() => {
    expect(timeouts(view)).toEqual(["undefined", "8000"]);
  });
});
