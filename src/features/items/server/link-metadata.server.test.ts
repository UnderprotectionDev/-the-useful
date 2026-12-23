import { expect, test } from "bun:test";

import { extractLinkMetadata } from "./link-metadata.server";

test("metadata limits long multilingual titles without splitting characters", async () => {
  const title = "Merhaba 🌍 ".repeat(300);
  const html = `<html><head><title>${title}</title></head></html>`;
  const metadata = await extractLinkMetadata(html, "https://example.test");
  expect(metadata.title).toBe("Merhaba 🌍 ".repeat(200));
});

test("metadata provides original text and resolves relative media links", async () => {
  const metadata = await extractLinkMetadata(
    '<title>Library &amp; Design</title><meta name="description" content="Useful references"><link rel="icon" href="/favicon.png">',
    "https://example.test"
  );
  expect(metadata).toEqual({
    title: "Library & Design",
    description: "Useful references",
    favicon: "https://example.test/favicon.png",
  });
});

test("metadata decodes the address of a preview image", async () => {
  const metadata = await extractLinkMetadata(
    '<meta property="og:image" content="/og?title=Dialog&amp;size=2">',
    "https://example.test"
  );
  expect(metadata).toEqual({
    image: "https://example.test/og?title=Dialog&size=2",
  });
});

test("metadata reads the page title, not the titles of its inline icons", async () => {
  const metadata = await extractLinkMetadata(
    "<head><title>Dialog</title></head><body><svg><title>Close icon</title></svg></body>",
    "https://example.test"
  );
  expect(metadata).toEqual({ title: "Dialog" });
});
