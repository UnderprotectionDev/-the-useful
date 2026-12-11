import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

export const routeFocusTarget = () => {
  const main = document.querySelector<HTMLElement>("#main-content");
  return main?.querySelector<HTMLElement>('h1[tabindex="-1"]') ?? main;
};

const pageIndex = (search: object) => ("page" in search ? search.page : 0);

// Focus the destination after Router has rendered a different page or a
// different URL-based list page. Modal-only and filter changes keep the
// owning control's focus.
export const useRouteHeadingFocus = () => {
  const router = useRouter();
  useEffect(
    () =>
      router.subscribe(
        "onRendered",
        ({ pathChanged, fromLocation, toLocation }) => {
          const pageChanged =
            fromLocation !== undefined &&
            pageIndex(fromLocation.search) !== pageIndex(toLocation.search);
          if ((pathChanged || pageChanged) && !toLocation.hash) {
            routeFocusTarget()?.focus({ preventScroll: true });
          }
        }
      ),
    [router]
  );
};
