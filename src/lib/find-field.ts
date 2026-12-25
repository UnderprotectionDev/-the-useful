import type { KeyboardEvent } from "react";

// Keys of a "Find" field above a list. Down steps into the list, at the marked
// first match when there is one, and Enter takes that match. The nearest
// `data-find` element holds both the field and the list.
export const findFieldKeys =
  (onEnter?: () => void) => (event: KeyboardEvent<HTMLElement>) => {
    if (event.nativeEvent.isComposing) {
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      onEnter?.();
    } else if (event.key === "ArrowDown") {
      const scope = event.currentTarget.closest("[data-find]");
      const row =
        scope?.querySelector<HTMLElement>("[data-first-match]") ??
        scope?.querySelector<HTMLElement>(
          ":is([role=treeitem], [role=option]):not([aria-disabled=true])"
        );
      if (row) {
        event.preventDefault();
        row.focus();
      }
    }
  };
