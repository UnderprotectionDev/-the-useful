import { useEffect } from "react";

import { publicEnv } from "@/env";

const pageTitle = (name: string) => `${name} · ${publicEnv.VITE_APP_NAME}`;

// A route's own tab title, so open tabs and history entries stay apart.
export const pageHead = (name: string | undefined) =>
  name === undefined ? {} : { meta: [{ title: pageTitle(name) }] };

// Keeps the tab up to date when the open Item or Collection is renamed.
export const usePageTitle = (name: string) => {
  useEffect(() => {
    document.title = pageTitle(name);
  }, [name]);
};
