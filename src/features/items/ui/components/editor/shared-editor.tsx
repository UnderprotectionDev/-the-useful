import { createClientOnlyFn } from "@tanstack/react-start";

import { preloadable } from "@/lib/preloadable";

export const [SharedEditor, preloadSharedEditor] = preloadable(
  createClientOnlyFn(async () => await import("./shared-editor.client"))
);
