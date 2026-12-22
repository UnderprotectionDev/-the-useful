import { Suspense } from "react";
import type { ComponentProps } from "react";

import { preloadSharedEditor } from "@/features/items/ui/components/editor/shared-editor";
import { preloadable } from "@/lib/preloadable";

const [Form, preloadForm] = preloadable(async () => {
  const [{ QuickCaptureForm: View }] = await Promise.all([
    import("./quick-capture-form"),
    preloadSharedEditor(),
  ]);
  return { default: View };
});

export const QuickCaptureForm = (props: ComponentProps<typeof Form>) => (
  <Suspense>
    <Form {...props} />
  </Suspense>
);

const preload = () => {
  void preloadForm();
};

// Spread on a button that opens the form: pointer or focus intent fetches it
// before the click.
export const captureIntent = { onPointerEnter: preload, onFocus: preload };
