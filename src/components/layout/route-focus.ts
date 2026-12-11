import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

export const routeFocusTarget = () => {
  const main = document.querySelector<HTMLElement>("#main-content");
  return main?.querySelector<HTMLElement>('h1[tabindex="-1"]') ?? main;
};

// Focus the destination after Router has rendered a different page. Search
// parameters and modal-only changes keep the owning control's focus.
export const useRouteHeadingFocus = () => {
  const router = useRouter();
  useEffect(
    () =>
      router.subscribe("onRendered", ({ pathChanged, toLocation }) => {
        if (pathChanged && !toLocation.hash) {
          routeFocusTarget()?.focus({ preventScroll: true });
        }
      }),
    [router]
  );
};
