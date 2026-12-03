import * as React from "react";

const MOBILE_BREAKPOINT = 900;
const mobileQuery = `(width < ${MOBILE_BREAKPOINT}px)`;

const subscribe = (onChange: () => void) => {
  const mql = window.matchMedia(mobileQuery);
  mql.addEventListener("change", onChange);
  return () => {
    mql.removeEventListener("change", onChange);
  };
};

export const useIsMobile = () =>
  React.useSyncExternalStore(
    subscribe,
    () => window.matchMedia(mobileQuery).matches,
    () => false
  );
