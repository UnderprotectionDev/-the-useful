import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

const routeFocusTarget = () => {
  const main = document.querySelector<HTMLElement>("#main-content");
  return main?.querySelector<HTMLElement>('h1[tabindex="-1"]') ?? main;
};

// An action can remove the control that started it, such as the row of a
// deleted entry. Once the page has settled, the focus that went with it moves
// to the given element or the page heading instead of the top of the document.
export const keepPageFocus = (
  target?: () => Element | null,
  leaving?: Element | null
) => {
  requestAnimationFrame(() => {
    const focused = document.activeElement;
    if (focused !== document.body && leaving?.contains(focused) !== true) {
      return;
    }
    const next = target?.();
    if (next instanceof HTMLElement && next.isConnected) {
      next.focus();
    }
    if (
      document.activeElement === document.body ||
      leaving?.contains(document.activeElement) === true
    ) {
      routeFocusTarget()?.focus({ preventScroll: true });
    }
  });
};

// An Undo leaves with its notice, so it lets go of the focus and the page takes
// it back once the action is done. Call it before closing the notice, which
// would hand the focus to the next one. The action reports its own failure.
export const runFromNotice = (
  pressed: EventTarget,
  action: () => Promise<unknown>
) => {
  if (pressed instanceof HTMLElement) {
    pressed.blur();
  }
  void (async () => {
    try {
      await action();
    } catch {
      // Already reported.
    }
    keepPageFocus();
  })();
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
