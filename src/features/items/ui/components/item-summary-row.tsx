import type { MouseEvent } from "react";

// A plain primary click opens the Item modal; modified clicks, middle clicks
// and the context menu keep the link's own behaviour (new tab, copy link).
export const opensInPlace = (event: MouseEvent) =>
  event.button === 0 &&
  !event.metaKey &&
  !event.ctrlKey &&
  !event.shiftKey &&
  !event.altKey;
