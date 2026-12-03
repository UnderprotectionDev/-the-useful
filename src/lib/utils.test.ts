import { expect, test } from "bun:test";

import { cn } from "./utils";

test("Paper typography and semantic text colors coexist when merging Tailwind classes", () => {
  expect(cn("text-label text-foreground", "text-body text-link")).toBe(
    "text-body text-link"
  );
  expect(cn("shadow-popover", "shadow-menu")).toBe("shadow-menu");
});
