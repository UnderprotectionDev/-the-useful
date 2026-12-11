import { getAuthConfig } from "@/env.server";

// Missing Origin is normal for non-browser MCP clients and direct server calls.
// A browser's explicit Origin/Fetch Metadata must agree with our configured origin.
export const hasTrustedOrigin = (request: Request) => {
  const config = getAuthConfig();
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  return (
    (origin === null ||
      (config !== null && origin === new URL(config.BETTER_AUTH_URL).origin)) &&
    (site === null || site === "same-origin" || site === "none")
  );
};
