import { expect, test } from "bun:test";

import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import sharp from "sharp";
import { z } from "zod";

import { startPrototype } from "./fixtures/mcp-prototype.server";

test("an authorized MCP client discovers the matching Collection and Item", async () => {
  const prototype = await startPrototype();
  const client = new Client({ name: "contract-test", version: "1" });
  try {
    await client.connect(
      new StreamableHTTPClientTransport(new URL("/mcp", prototype.url), {
        requestInit: {
          headers: { Authorization: "Bearer prototype-contract" },
        },
      })
    );
    const result = await client.callTool({
      name: "search_collections",
      arguments: { query: "Gallery" },
    });
    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toEqual({
      collections: [
        {
          id: "gallery",
          name: "Synthetic Gallery",
          items: [{ id: "sample", title: "Shape study" }],
        },
      ],
    });
  } finally {
    await client.close();
    await prototype.stop();
  }
});

test("selected Item exposes complete text, code and original file paths", async () => {
  const prototype = await startPrototype();
  const client = new Client({ name: "contract-test", version: "1" });
  try {
    await client.connect(
      new StreamableHTTPClientTransport(new URL("/mcp", prototype.url), {
        requestInit: {
          headers: { Authorization: "Bearer prototype-contract" },
        },
      })
    );
    const result = await client.callTool({
      name: "read_item",
      arguments: { itemId: "sample" },
    });
    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toMatchObject({
      id: "sample",
      title: "Shape study",
      text: "A synthetic study for comparing visual elements.",
      code: "export const greeting = 'Hello, shapes!';\n",
      assets: [
        { relativePath: "images/study.png", mediaType: "image/png" },
        { relativePath: "src/greeting.ts", mediaType: "text/plain" },
        {
          relativePath: "data/sample.bin",
          mediaType: "application/octet-stream",
        },
      ],
    });
  } finally {
    await client.close();
    await prototype.stop();
  }
});

test("the image content block contains real pixels and protected download returns the original bytes", async () => {
  const prototype = await startPrototype();
  const client = new Client({ name: "contract-test", version: "1" });
  const headers = { Authorization: "Bearer prototype-contract" };
  try {
    await client.connect(
      new StreamableHTTPClientTransport(new URL("/mcp", prototype.url), {
        requestInit: { headers },
      })
    );
    const detail = await client.callTool({
      name: "read_item",
      arguments: { itemId: "sample" },
    });
    const { assets } = z
      .object({
        assets: z.array(
          z.object({
            id: z.string(),
            downloadPath: z.string(),
            relativePath: z.string(),
          })
        ),
      })
      .parse(detail.structuredContent);
    const [image, source, binary] = assets;
    if (!(image && source && binary)) {
      throw new Error("Missing original asset reference");
    }
    const result = await client.callTool({
      name: "inspect_image",
      arguments: { itemId: "sample", assetId: image.id },
    });
    const block = result.content?.find((content) => content.type === "image");
    if (block?.type !== "image") {
      throw new Error("Missing image block");
    }
    expect(block.mimeType).toBe("image/png");
    const png = Buffer.from(block.data, "base64");
    expect(await sharp(png).metadata()).toMatchObject({
      width: 320,
      height: 200,
    });
    const imageResponse = await fetch(
      new URL(image.downloadPath, prototype.url),
      { headers }
    );
    expect(Buffer.from(await imageResponse.arrayBuffer())).toEqual(png);

    const sourceResponse = await fetch(
      new URL(source.downloadPath, prototype.url),
      { headers }
    );
    expect(Buffer.from(await sourceResponse.arrayBuffer())).toEqual(
      Buffer.from("\uFEFFexport const greeting = 'Hello, shapes!';\r\n")
    );
    const binaryResponse = await fetch(
      new URL(binary.downloadPath, prototype.url),
      { headers }
    );
    expect(new Uint8Array(await binaryResponse.arrayBuffer())).toEqual(
      new Uint8Array([0, 255, 13, 10, 128, 42, 0])
    );
    const unauthorized = await fetch(
      new URL(binary.downloadPath, prototype.url)
    );
    expect(unauthorized.status).toBe(401);
  } finally {
    await client.close();
    await prototype.stop();
  }
});

test("an uploaded image and original binary file become readable on the newly created Item", async () => {
  const prototype = await startPrototype();
  const client = new Client({ name: "contract-test", version: "1" });
  const headers = { Authorization: "Bearer prototype-contract" };
  try {
    await client.connect(
      new StreamableHTTPClientTransport(new URL("/mcp", prototype.url), {
        requestInit: { headers },
      })
    );
    const image = await sharp({
      create: { width: 8, height: 8, channels: 3, background: "blue" },
    })
      .png()
      .toBuffer();
    const files = [
      { path: "new/image.png", type: "image/png", bytes: image },
      {
        path: "new/bytes.bin",
        type: "application/octet-stream",
        bytes: Buffer.from([255, 0, 42, 128]),
      },
    ];
    const uploadIds = await Promise.all(
      files.map(async (file) => {
        const url = new URL("/uploads", prototype.url);
        url.searchParams.set("relativePath", file.path);
        const upload = await fetch(url, {
          method: "POST",
          headers: { ...headers, "Content-Type": file.type },
          body: new Uint8Array(file.bytes),
        });
        expect(upload.status).toBe(201);
        return z.object({ uploadId: z.string() }).parse(await upload.json())
          .uploadId;
      })
    );
    const creation = await client.callTool({
      name: "create_item",
      arguments: {
        collectionId: "gallery",
        title: "New study",
        text: "Another study",
        uploadIds,
      },
    });
    expect(creation.isError).not.toBe(true);
    const { id } = z
      .object({ id: z.string() })
      .parse(creation.structuredContent);
    const detail = await client.callTool({
      name: "read_item",
      arguments: { itemId: id },
    });
    expect(detail.structuredContent).toMatchObject({
      title: "New study",
      text: "Another study",
      origin: "contract",
      maturity: "Raw",
    });
    const { assets } = z
      .object({
        assets: z.array(
          z.object({ relativePath: z.string(), downloadPath: z.string() })
        ),
      })
      .parse(detail.structuredContent);
    expect(assets.map((asset) => asset.relativePath)).toEqual(
      files.map((file) => file.path)
    );
    await Promise.all(
      assets.map(async (asset, i) => {
        const file = files[i];
        if (!file) {
          throw new Error("Unexpected asset");
        }
        const response = await fetch(
          new URL(asset.downloadPath, prototype.url),
          {
            headers,
          }
        );
        expect(Buffer.from(await response.arrayBuffer())).toEqual(file.bytes);
      })
    );
  } finally {
    await client.close();
    await prototype.stop();
  }
});
