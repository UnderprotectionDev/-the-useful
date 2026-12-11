import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterClient } from "@orpc/server";
import type { BrowserContext } from "@playwright/test";

import type { rpcRouter } from "@/server/orpc/router.server";

export const ownerClient = async (
  context: BrowserContext,
  baseURL: string | undefined
) => {
  if (baseURL === undefined) {
    throw new Error("Missing baseURL");
  }
  const cookie = execFileSync(
    "bun",
    [fileURLToPath(new URL("owner-session.ts", import.meta.url))],
    { encoding: "utf-8" }
  );
  const separator = cookie.indexOf("=");
  await context.addCookies([
    {
      name: cookie.slice(0, separator),
      value: cookie.slice(separator + 1),
      url: baseURL,
    },
  ]);
  return createORPCClient<RouterClient<typeof rpcRouter>>(
    new RPCLink({ origin: baseURL, url: "/api/rpc", headers: { cookie } })
  );
};
