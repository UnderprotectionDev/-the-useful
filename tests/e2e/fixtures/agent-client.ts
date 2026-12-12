import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";

export const connectAgent = async (
  baseURL: string | undefined,
  credential: string
) => {
  const client = new Client({ name: "agent-discovery-contract", version: "1" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL("/api/mcp", baseURL), {
      requestInit: { headers: { Authorization: `Bearer ${credential}` } },
    })
  );
  return client;
};
