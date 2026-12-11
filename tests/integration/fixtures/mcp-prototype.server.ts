import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { mcp, McpRegistrar } from "@orpc/mcp";
import { os } from "@orpc/server";
import { S3Client } from "bun";
import sharp from "sharp";
import { z } from "zod";

const collection = { id: "gallery", name: "Synthetic Gallery" };
const code = "export const greeting = 'Hello, shapes!';\n";

interface Asset {
  id: string;
  relativePath: string;
  mediaType: string;
  size: number;
  sha256: string;
}

interface Item {
  id: string;
  title: string;
  text: string;
  code: string;
  origin: string;
  maturity: "Raw";
  collectionId: string;
  assets: Asset[];
}

const startStorage = () => {
  const objects = new Map<string, ArrayBuffer>();
  const stub = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: async (request) => {
      const key = new URL(request.url).pathname;
      if (request.method === "PUT") {
        objects.set(key, await request.arrayBuffer());
        return new Response(null, { headers: { ETag: '"stub"' } });
      }
      if (request.method === "DELETE") {
        objects.delete(key);
        return new Response(null, { status: 204 });
      }
      const body = objects.get(key);
      if (!(body && request.method === "GET")) {
        return new Response(null, { status: 404 });
      }
      return new Response(body, { headers: { ETag: '"stub"' } });
    },
  });
  return {
    stub,
    storage: new S3Client({
      endpoint: stub.url.origin,
      bucket: "prototype-only",
      accessKeyId: "synthetic",
      secretAccessKey: "synthetic",
      region: "auto",
    }),
  };
};

const connectionKeys = new Map([
  ["Bearer prototype-contract", "contract"],
  ["Bearer prototype-codex", "codex"],
  ["Bearer prototype-claude", "claude"],
]);

interface AuditEvent {
  client: string;
  operation: string;
  id?: string;
  size?: number;
  sha256?: string;
}

export const startPrototype = async (audit?: (event: AuditEvent) => void) => {
  const { stub, storage } = startStorage();
  const store = async (
    relativePath: string,
    mediaType: string,
    bytes: Uint8Array
  ): Promise<Asset> => {
    const id = crypto.randomUUID();
    await storage.write(id, bytes);
    return {
      id,
      relativePath,
      mediaType,
      size: bytes.byteLength,
      sha256: new Bun.CryptoHasher("sha256").update(bytes).digest("hex"),
    };
  };
  const png = await sharp(
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="white"/><circle cx="80" cy="55" r="32" fill="purple"/><path d="M215 28 L270 92 L160 92 Z" fill="orange"/><rect x="120" y="130" width="70" height="45" fill="teal"/></svg>'
    )
  )
    .png()
    .toBuffer();
  const sample: Item = {
    id: "sample",
    title: "Shape study",
    text: "A synthetic study for comparing visual elements.",
    code,
    origin: "owner",
    maturity: "Raw",
    collectionId: collection.id,
    assets: [
      await store("images/study.png", "image/png", png),
      await store(
        "src/greeting.ts",
        "text/plain",
        new TextEncoder().encode(`\uFEFF${code.replaceAll("\n", "\r\n")}`)
      ),
      await store(
        "data/sample.bin",
        "application/octet-stream",
        new Uint8Array([0, 255, 13, 10, 128, 42, 0])
      ),
    ],
  };
  const items = new Map([[sample.id, sample]]);
  const uploads = new Map<string, { connection: string; asset: Asset }>();
  const procedure = os.$context<{ connection: string }>();
  const findAsset = (assetId: string) =>
    [...items.values()]
      .flatMap((item) => item.assets)
      .find((asset) => asset.id === assetId);
  const registrar = new McpRegistrar({
    search_collections: procedure
      .meta(
        mcp.tool({
          description:
            "Search the synthetic Library Collections and discover short Item results.",
        })
      )
      .input(z.object({ query: z.string() }))
      .handler(({ input, context }) => {
        audit?.({
          client: context.connection,
          operation: "search_collections",
        });
        return {
          collections: collection.name
            .toLowerCase()
            .includes(input.query.toLowerCase())
            ? [
                {
                  ...collection,
                  items: [...items.values()].map(({ id, title }) => ({
                    id,
                    title,
                  })),
                },
              ]
            : [],
        };
      }),
    read_item: procedure
      .meta(
        mcp.tool({
          description:
            "Read the complete selected Item, including code and original asset references.",
        })
      )
      .input(z.object({ itemId: z.string() }))
      .handler(({ input, context }) => {
        const item = items.get(input.itemId);
        if (!item) {
          throw new Error("Item not found");
        }
        audit?.({
          client: context.connection,
          operation: "read_item",
          id: item.id,
        });
        return {
          ...item,
          assets: item.assets.map((asset) => ({
            ...asset,
            downloadPath: `/assets/${asset.id}`,
          })),
        };
      }),
    create_item: procedure
      .meta(
        mcp.tool({
          description:
            "Create a new Raw Item in an existing Collection using upload IDs returned by POST /uploads?relativePath=... (send original bytes and Content-Type with the same Authorization). Only call on explicit user request.",
        })
      )
      .input(
        z.object({
          collectionId: z.literal(collection.id),
          title: z.string().min(1),
          text: z.string(),
          uploadIds: z.array(z.uuid()).min(1).max(5),
        })
      )
      .handler(({ input, context }) => {
        const assets = input.uploadIds.map((id) => {
          const upload = uploads.get(id);
          if (upload?.connection !== context.connection) {
            throw new Error("Upload not found");
          }
          return upload.asset;
        });
        if (
          new Set(assets.map((asset) => asset.relativePath)).size !==
          assets.length
        ) {
          throw new Error("Duplicate relative paths");
        }
        const item: Item = {
          id: crypto.randomUUID(),
          title: input.title,
          text: input.text,
          code: "",
          origin: context.connection,
          maturity: "Raw",
          collectionId: collection.id,
          assets,
        };
        items.set(item.id, item);
        for (const id of input.uploadIds) {
          uploads.delete(id);
        }
        audit?.({
          client: context.connection,
          operation: "create_item",
          id: item.id,
        });
        return { id: item.id };
      }),
  });
  const handler = createMcpHandler(async ({ authInfo }) => {
    const connection = authInfo?.clientId;
    if (connection === undefined) {
      throw new Error("Missing prototype connection");
    }
    const mcpServer = new McpServer({
      name: "synthetic-library",
      version: "1",
    });
    await registrar.register(mcpServer, { context: { connection } });
    mcpServer.registerTool(
      "inspect_image",
      {
        description:
          "Return the actual stored image as an MCP image block for visual inspection.",
        inputSchema: z.object({ itemId: z.string(), assetId: z.string() }),
      },
      async ({ itemId, assetId }) => {
        const asset = items
          .get(itemId)
          ?.assets.find((candidate) => candidate.id === assetId);
        if (asset?.mediaType !== "image/png") {
          return {
            isError: true,
            content: [{ type: "text", text: "Image not found" }],
          };
        }
        const bytes = await storage.file(assetId).arrayBuffer();
        audit?.({
          client: connection,
          operation: "inspect_image",
          id: assetId,
          size: asset.size,
          sha256: asset.sha256,
        });
        return {
          content: [
            { type: "text", text: "Original image" },
            {
              type: "image",
              mimeType: "image/png",
              data: Buffer.from(bytes).toString("base64"),
            },
          ],
        };
      }
    );
    return mcpServer;
  });
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    maxRequestBodySize: 1024 * 1024,
    fetch: async (request) => {
      const token = request.headers.get("authorization") ?? "";
      const connection = connectionKeys.get(token);
      if (connection === undefined) {
        return new Response("Unauthorized", { status: 401 });
      }
      const url = new URL(request.url);
      const path = url.pathname;
      if (path === "/uploads" && request.method === "POST") {
        const relativePath = url.searchParams.get("relativePath");
        const mediaType = request.headers.get("content-type");
        if (
          !(
            relativePath !== null &&
            relativePath
              .split("/")
              .every(
                (segment) =>
                  segment !== "" && segment !== "." && segment !== ".."
              ) &&
            mediaType !== null &&
            mediaType !== ""
          )
        ) {
          return new Response("Missing valid relativePath or Content-Type", {
            status: 400,
          });
        }
        const bytes = new Uint8Array(await request.arrayBuffer());
        if (bytes.byteLength === 0) {
          return new Response("Empty upload", { status: 400 });
        }
        const asset = await store(relativePath, mediaType, bytes);
        uploads.set(asset.id, { connection, asset });
        audit?.({
          client: connection,
          operation: "upload",
          id: asset.id,
          size: asset.size,
          sha256: asset.sha256,
        });
        return Response.json(
          { uploadId: asset.id, sha256: asset.sha256, size: asset.size },
          { status: 201 }
        );
      }
      if (path.startsWith("/assets/") && request.method === "GET") {
        const asset = findAsset(path.slice("/assets/".length));
        if (!asset) {
          return new Response("Asset not found", { status: 404 });
        }
        audit?.({
          client: connection,
          operation: "download",
          id: asset.id,
          size: asset.size,
          sha256: asset.sha256,
        });
        return new Response(storage.file(asset.id).stream(), {
          headers: {
            "Content-Type": asset.mediaType,
            "Content-Length": String(asset.size),
          },
        });
      }
      if (path !== "/mcp") {
        return new Response("Not found", { status: 404 });
      }
      return await handler.fetch(request, {
        authInfo: { token, clientId: connection, scopes: ["read", "create"] },
      });
    },
  });
  return {
    url: server.url,
    stop: async () => {
      await handler.close();
      await server.stop(true);
      await stub.stop(true);
    },
  };
};

if (import.meta.main) {
  const prototype = await startPrototype((event) => {
    process.stdout.write(`${JSON.stringify(event)}\n`);
  });
  process.stdout.write(`${JSON.stringify({ url: prototype.url.origin })}\n`);
}
