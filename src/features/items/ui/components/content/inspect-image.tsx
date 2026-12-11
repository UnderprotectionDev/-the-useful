import { lazy, Suspense } from "react";
import type { ComponentProps } from "react";

const ImageInspector = lazy(async () => await import("./image-inspector"));

export const InspectImage = (props: ComponentProps<typeof ImageInspector>) => (
  <Suspense fallback={<output>Opening image…</output>}>
    <ImageInspector {...props} />
  </Suspense>
);
