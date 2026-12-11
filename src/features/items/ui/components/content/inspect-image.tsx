import { lazy, Suspense } from "react";
import type { ComponentProps } from "react";

import { DialogHotkeyScope } from "@/components/ui/dialog-hotkey-scope";

const ImageInspector = lazy(async () => await import("./image-inspector"));

export const InspectImage = (props: ComponentProps<typeof ImageInspector>) => (
  <DialogHotkeyScope>
    <Suspense fallback={<output>Opening image…</output>}>
      <ImageInspector {...props} />
    </Suspense>
  </DialogHotkeyScope>
);
