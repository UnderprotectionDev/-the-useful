import { constants, createGzip } from "node:zlib";

const acceptsGzip = (header: string | null) =>
  (header ?? "").split(",").some((entry) => {
    const [name, ...parameters] = entry.split(";").map((part) => part.trim());
    return (
      name?.toLowerCase() === "gzip" &&
      !parameters.some((parameter) => /^q=0(?:\.0*)?$/iu.test(parameter))
    );
  });

// CompressionStream holds output until its input ends, which would stop React
// from streaming the page. Z_SYNC_FLUSH sends each rendered chunk at once.
const streamingGzip = () => {
  const gzip = createGzip({ flush: constants.Z_SYNC_FLUSH });
  const compressed: Buffer[] = [];
  gzip.on("data", (chunk: Buffer) => {
    compressed.push(chunk);
  });
  // Enqueueing here, not in the event above, lets the stream itself handle a
  // visitor who leaves before the page ends.
  const send = (controller: TransformStreamDefaultController<Uint8Array>) => {
    for (const chunk of compressed.splice(0)) {
      controller.enqueue(chunk);
    }
  };
  return new TransformStream<Uint8Array, Uint8Array>({
    async transform(chunk, controller) {
      const written = Promise.withResolvers<undefined>();
      gzip.write(chunk, () => {
        written.resolve(undefined);
      });
      await written.promise;
      send(controller);
    },
    async flush(controller) {
      const ended = Promise.withResolvers<undefined>();
      gzip.once("end", () => {
        ended.resolve(undefined);
      });
      gzip.end();
      await ended.promise;
      send(controller);
    },
  });
};

export const compressHtml = (request: Request, response: Response) => {
  if (
    response.body === null ||
    response.headers.has("Content-Encoding") ||
    response.headers.get("Content-Type")?.startsWith("text/html") !== true
  ) {
    return response;
  }
  const headers = new Headers(response.headers);
  headers.append("Vary", "Accept-Encoding");
  if (!acceptsGzip(request.headers.get("Accept-Encoding"))) {
    return new Response(response.body, { status: response.status, headers });
  }
  headers.set("Content-Encoding", "gzip");
  headers.delete("Content-Length");
  return new Response(response.body.pipeThrough(streamingGzip()), {
    status: response.status,
    headers,
  });
};
