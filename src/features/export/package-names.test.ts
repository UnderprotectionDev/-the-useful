import { expect, test } from "bun:test";

import { folderNames, packageEntryName } from "./package-names";

test("keeps readable names and replaces characters folders cannot hold", () => {
  expect(packageEntryName("Accessible breadcrumb")).toBe(
    "Accessible breadcrumb"
  );
  expect(packageEntryName("UI / UX: forms?")).toBe("UI - UX- forms-");
  expect(packageEntryName("  Trailing dots...  ")).toBe("Trailing dots");
  expect(packageEntryName(".env notes")).toBe("_env notes");
  expect(packageEntryName("CON")).toBe("CON_");
  expect(packageEntryName("   ")).toBe("Untitled");
  expect(packageEntryName("a".repeat(150))).toBe("a".repeat(100));
});

test("suffixes later entries whose names collide ignoring case", () => {
  const names = folderNames(["README.md"]);
  expect(names("Same title", ".md")).toBe("Same title.md");
  expect(names("same TITLE", ".md")).toBe("same TITLE (2).md");
  expect(names("Same title", ".md")).toBe("Same title (3).md");
  expect(names("Same title", "")).toBe("Same title");
  expect(names("readme", ".md")).toBe("readme (2).md");
});

test("fits UTF-8 names, extensions and collision suffixes in 255 bytes", () => {
  const encoder = new TextEncoder();
  const cjk = "界".repeat(100);
  const names = folderNames();
  const base = packageEntryName(cjk);
  expect(encoder.encode(base)).toHaveLength(255);
  expect(names(base, ".md")).toBe(`${"界".repeat(84)}.md`);
  expect(names(base, ".md")).toBe(`${"界".repeat(82)} (2).md`);
  const family = "👩‍👩‍👧‍👦";
  expect(names(packageEntryName(family.repeat(12)), ".md")).toBe(
    `${family.repeat(10)}.md`
  );
});
