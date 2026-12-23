import { connect, createServer } from "node:net";
import type { Socket } from "node:net";

// Forwards TCP to a local service and holds every chunk for half a round trip,
// so a local database or bucket answers as slowly as the hosted one.
const forward = (
  from: Socket,
  to: Socket,
  delay: number,
  onChunk?: () => void
) => {
  from.on("data", (chunk) => {
    onChunk?.();
    setTimeout(() => {
      if (!to.destroyed) {
        to.write(chunk);
      }
    }, delay);
  });
  from.on("close", () => {
    setTimeout(() => {
      to.destroy();
    }, delay);
  });
  from.on("error", () => {
    to.destroy();
  });
};

export const startLatencyProxy = async (target: URL, roundTrip: number) => {
  const delay = roundTrip / 2;
  const server = createServer((client) => {
    const upstream = connect(Number(target.port), target.hostname);
    client.setNoDelay(true);
    upstream.setNoDelay(true);
    forward(client, upstream, delay);
    forward(upstream, client, delay);
  });
  const { promise, resolve } = Promise.withResolvers<undefined>();
  server.listen(0, "127.0.0.1", () => {
    resolve(undefined);
  });
  await promise;
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("The proxy has no port");
  }
  const url = new URL(target);
  url.port = String(address.port);
  return { url: url.href, close: () => server.close() };
};
