import { RPCHandler } from "@orpc/server/fetch";
import { ResponseCompressionHandlerPlugin } from "@orpc/server/plugins";
import { createFileRoute } from "@tanstack/react-router";

import { rpcRouter } from "@/server/orpc/router.server";
import { createRpcContext } from "@/server/request-context.server";

const handler = new RPCHandler(rpcRouter, {
  plugins: [new ResponseCompressionHandlerPlugin({ encodings: ["gzip"] })],
});

export const Route = createFileRoute("/api/rpc/$")({
  server: {
    handlers: {
      ANY: async ({ request }) => {
        const { response } = await handler.handle(request, {
          prefix: "/api/rpc",
          context: createRpcContext(request),
        });
        if (!response) {
          return new Response("Not found", { status: 404 });
        }
        response.headers.set("Cache-Control", "private, no-store");
        return response;
      },
    },
  },
});
