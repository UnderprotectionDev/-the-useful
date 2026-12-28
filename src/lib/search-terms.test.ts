import { expect, test } from "bun:test";

import { searchPattern, searchTerms } from "./search-terms";

test("path separators and punctuation only join words", () => {
  expect(searchTerms("Design / Forms")).toEqual(["Design", "Forms"]);
  expect(searchTerms("Design › Forms › Validation")).toEqual([
    "Design",
    "Forms",
    "Validation",
  ]);
  expect(searchTerms("form form - validation")).toEqual(["form", "validation"]);
});

test("a query without words is matched as typed", () => {
  expect(searchTerms("")).toEqual([]);
  expect(searchTerms("=>")).toEqual(["=>"]);
  expect(searchTerms("/")).toEqual(["/"]);
});

test("a pasted sentence keeps a bounded number of terms", () => {
  expect(searchTerms("a b c d e f g h i j")).toEqual([
    "a",
    "b",
    "c",
    "d",
    "e",
    "f",
    "g",
    "h i j",
  ]);
});

const found = (text: string, query: string) => [
  ...(text.match(searchPattern(query, "giu")) ?? []),
];

test("the whole query is found before its words", () => {
  expect(found("Inline form validation, form", "form validation")).toEqual([
    "form validation",
    "form",
  ]);
  expect(found("a.b and axb", "a.b")).toEqual(["a.b"]);
});
