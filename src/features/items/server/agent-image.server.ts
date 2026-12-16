import type { CallToolResult, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

import { hasValidatedImageMetadata } from "@/features/assets/public.server";
import {
  hasReadScope,
  readPermissionRequired,
} from "@/server/access/agent-procedure.server";
import { logger } from "@/server/logger.server";
import { findStoredFile } from "@/server/storage/storage.server";

import { agentAssetDownloadPath } from "./agent-asset.server";
import { findCurrentItemAsset } from "./content-asset-records.server";

const inlineImageLimit = 1024 * 1024;
const inlineImageTypes = new Set(["image/png", "image/jpeg", "image/webp"]);
const inputSchema = z.strictObject({
  itemId: z.uuid(),
  assetId: z.uuid(),
  delivery: z.enum(["inline", "download"]).optional(),
});

const toolError = (status: string, text: string): CallToolResult => ({
  isError: true,
  content: [{ type: "text", text }],
  structuredContent: { status },
});

const downloadRequired = (
  reason: "client_display_unavailable" | "unsupported_format" | "too_large",
  text: string,
  downloadPath: string
): CallToolResult => ({
  content: [
    {
      type: "text",
      text: `${text} Download the original with a Bearer-authenticated GET on the MCP server origin at ${downloadPath}.`,
    },
  ],
  structuredContent: { status: "download_required", reason, downloadPath },
});

export const registerInspectImage = (
  server: McpServer,
  context: { ownerId: string; scopes: string[] }
) =>
  server.registerTool(
    "inspect_image",
    {
      description:
        "Return the actual original image for one selected Item and asset from read_item. If the client cannot display an MCP image block, set delivery to download for the authenticated original file path. Use only when explicitly requested by the user.",
      annotations: { readOnlyHint: true },
      inputSchema,
    },
    async ({ itemId, assetId, delivery }): Promise<CallToolResult> => {
      if (!hasReadScope(context.scopes)) {
        return toolError("forbidden", readPermissionRequired);
      }
      try {
        const entry = await findCurrentItemAsset(
          context.ownerId,
          itemId,
          assetId
        );
        if (!entry) {
          return toolError("not_found", "Stored image not found.");
        }
        const file = await findStoredFile(entry.id);
        if (!file) {
          return toolError("not_found", "Stored image not found.");
        }
        const downloadPath = agentAssetDownloadPath(entry.itemId, entry.id);
        if (delivery === "download") {
          return downloadRequired(
            "client_display_unavailable",
            "The client requested download because image display is unavailable.",
            downloadPath
          );
        }
        const { mediaType } = entry;
        if (
          mediaType === null ||
          !inlineImageTypes.has(mediaType) ||
          !hasValidatedImageMetadata(entry)
        ) {
          return downloadRequired(
            "unsupported_format",
            "This stored format is unavailable as an MCP image block.",
            downloadPath
          );
        }
        if (file.size > inlineImageLimit) {
          return downloadRequired(
            "too_large",
            "The original exceeds the MCP inline image limit.",
            downloadPath
          );
        }
        const bytes = Buffer.alloc(file.size);
        let offset = 0;
        for await (const chunk of file.stream()) {
          bytes.set(chunk, offset);
          offset += chunk.byteLength;
        }
        if (offset !== file.size || offset === 0) {
          throw new Error("Incomplete stored image.");
        }
        return {
          content: [
            { type: "text", text: "Original stored image." },
            {
              type: "image",
              mimeType: mediaType,
              data: bytes.toString("base64"),
            },
          ],
          structuredContent: { status: "image" },
        };
      } catch {
        logger.warn({ operation: "inspect_image", code: "ASSET_READ_FAILED" });
        return toolError(
          "temporarily_unavailable",
          "Stored image temporarily unavailable."
        );
      }
    }
  );
