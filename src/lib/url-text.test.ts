import { expect, test } from "bun:test";

import {
  defaultStringifySearch,
  parseSearchWith,
} from "@tanstack/react-router";

import { allItemsSearch } from "@/features/library/params";
import { searchParams } from "@/features/search/params";

import { parseUrlValue } from "./url-text";

const parse = parseSearchWith(parseUrlValue);
const texts = [
  "2024",
  "1e5",
  "173e5766",
  "007",
  "1.0",
  "true",
  "null",
  "notes",
];

test("search text in an address stays the text that was typed", () => {
  for (const text of texts) {
    for (const address of [
      `?query=${text}`,
      defaultStringifySearch({ query: text }),
    ]) {
      expect(searchParams.parse(parse(address)).query).toBe(text);
      expect(allItemsSearch.parse(parse(address)).query).toBe(text);
    }
  }
  expect(searchParams.parse(parse("")).query).toBe("");
  expect(searchParams.parse(parse("?query=a&page=2")).page).toBe(2);
});
