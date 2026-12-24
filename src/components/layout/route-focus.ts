import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

const routeFocusTarget = () => {
  const main = document.querySelector<HTMLElement>("#main-content");
  return main?.querySelector<HTMLElement>('h1[tabindex="-1"]') ?? main;
};

// An action can remove the control that started it, such as the row of a
// deleted entry. Once the page has settled, the focus that went with it moves
// to the given element or the page heading instead of the top of the document.
export const keepPageFocus = (target?: () => Element | null) => {
  requestAnimationFrame(() => {
    if (document.activeElement !== document.body) {
      return;
    }
    const next = target?.();
    if (next instanceof HTMLElement && next.isConnected) {
      next.focus();
    }
    if (document.activeElement === document.body) {
      routeFocusTarget()?.focus({ preventScroll: true });
    }
  });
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
