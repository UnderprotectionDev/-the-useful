import { expect, test } from "bun:test";

import { boundedHtml, fetchPublicHtml } from "./public-html.server";

const head = "<html><head><title>Long page</title></head>";

test("a page longer than the limit still gives its head", async () => {
  const html = await boundedHtml(new Response(head + "x".repeat(1_200_000)));
  expect(html?.startsWith(head)).toBe(true);
  expect(html?.length).toBe(256 * 1024);
});

test("a short page is read whole", async () => {
  expect(await boundedHtml(new Response(head))).toBe(head);
});

const redirect = (location: string) =>
  new Response(null, { status: 307, headers: { location } });
const page = () =>
  new Response(head, { headers: { "content-type": "text/html" } });
// Answers each address from a table and records the addresses connected to.
const site = (answers: Record<string, () => Response>) => {
  const visited: string[] = [];
  return {
    visited,
    request: async (url: URL) => {
      visited.push(url.href);
      return await Promise.resolve(
        answers[url.href]?.() ?? new Response(null, { status: 404 })
      );
    },
  };
};

test("a redirect is followed and gives the address the page was read from", async () => {
  const { request } = site({
    "https://1.1.1.1/docs": () => redirect("/docs/base"),
    "https://1.1.1.1/docs/base": page,
  });
  expect(await fetchPublicHtml("https://1.1.1.1/docs", request)).toEqual({
    html: head,
    url: "https://1.1.1.1/docs/base",
  });
});

test.each([
  "http://127.0.0.1/",
  "http://10.0.0.8/",
  "http://169.254.169.254/latest/meta-data",
  "http://[::1]/",
  "http://1.1.1.1:8080/",
  "http://user:secret@1.1.1.1/",
  "file:///etc/hosts",
])("a redirect to %s is never connected to", async (location) => {
  const { request, visited } = site({
    "http://1.1.1.1/": () => redirect(location),
  });
  expect(await fetchPublicHtml("http://1.1.1.1/", request)).toBeNull();
  expect(visited).toEqual(["http://1.1.1.1/"]);
});

test("a redirect from https to http is refused", async () => {
  const { request, visited } = site({
    "https://1.1.1.1/": () => redirect("http://1.1.1.1/plain"),
    "http://1.1.1.1/plain": page,
  });
  expect(await fetchPublicHtml("https://1.1.1.1/", request)).toBeNull();
  expect(visited).toHaveLength(1);
});

test("a redirect loop ends after five redirects", async () => {
  const { request, visited } = site({
    "https://1.1.1.1/": () => redirect("/"),
  });
  expect(await fetchPublicHtml("https://1.1.1.1/", request)).toBeNull();
  expect(visited).toHaveLength(6);
});
