import { expect, test } from "bun:test";
import { gunzipSync } from "node:zlib";

import { compressHtml } from "./compress-html.server";

const request = (acceptEncoding: string) =>
  new Request("http://localhost/", {
    headers: { "Accept-Encoding": acceptEncoding },
  });

test("compressed pages keep streaming and round-trip", async () => {
  const suspended = Promise.withResolvers<undefined>();
  const encoder = new TextEncoder();
  const response = compressHtml(
    request("gzip, deflate, br"),
    new Response(
      new ReadableStream<Uint8Array>({
        async start(controller) {
          controller.enqueue(encoder.encode("<p>shell</p>"));
          await suspended.promise;
          controller.enqueue(encoder.encode("<p>içerik</p>"));
          controller.close();
        },
      }),
      { headers: { "Content-Type": "text/html; charset=utf-8" } }
    )
  );
  expect(response.headers.get("Content-Encoding")).toBe("gzip");
  expect(response.headers.get("Vary")).toBe("Accept-Encoding");
  if (response.body === null) {
    throw new Error("Expected a page body");
  }
  const chunks: Uint8Array[] = [];
  const shell = new DecompressionStream("gzip");
  const [preview, rest] = response.body.tee();
  // The shell must decode while the suspended part is still pending.
  const reader = preview.pipeThrough(shell).getReader();
  const first = await reader.read();
  expect(new TextDecoder().decode(first.value)).toBe("<p>shell</p>");
  suspended.resolve(undefined);
  for await (const chunk of rest) {
    chunks.push(chunk);
  }
  expect(gunzipSync(Buffer.concat(chunks)).toString()).toBe(
    "<p>shell</p><p>içerik</p>"
  );
});

test("only pages for clients that accept gzip are compressed", () => {
  const html = { headers: { "Content-Type": "text/html" } };
  for (const [accepted, response] of [
    ["br", new Response("page", html)],
    ["gzip;q=0, br", new Response("page", html)],
    ["gzip", new Response("bytes")],
    [
      "gzip",
      new Response("{}", { headers: { "Content-Type": "application/json" } }),
    ],
  ] as const) {
    expect(
      compressHtml(request(accepted), response).headers.has("Content-Encoding")
    ).toBe(false);
  }
});

test("a visitor leaving before the page ends stops rendering cleanly", async () => {
  let stopped = 0;
  const leave = async () => {
    const response = compressHtml(
      request("gzip"),
      new Response(
        new ReadableStream<Uint8Array>({
          pull(controller) {
            controller.enqueue(crypto.getRandomValues(new Uint8Array(60_000)));
          },
          cancel() {
            stopped += 1;
          },
        }),
        { headers: { "Content-Type": "text/html" } }
      )
    );
    const reader = response.body?.getReader();
    await reader?.read();
    await reader?.cancel();
  };
  await Promise.all(Array.from({ length: 20 }, leave));
  // Compression already under way finishes after the visitor has left.
  await Bun.sleep(50);
  expect(stopped).toBe(20);
});
