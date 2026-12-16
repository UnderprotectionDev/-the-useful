import { z } from "zod";

import { originalAssetResponse } from "@/features/assets/public.server";
import { authorizeAgentRequest } from "@/server/access/agent-http.server";
import { readPermissionRequired } from "@/server/access/agent-procedure.server";
import { logger } from "@/server/logger.server";
import {
  findStoredFile,
  startStoredFileStream,
} from "@/server/storage/storage.server";

import { findCurrentItemAsset } from "./content-asset-records.server";

const downloadParams = z.object({ itemId: z.uuid(), assetId: z.uuid() });
const operation = "agent_download";
const headers = { "Cache-Control": "private, no-store" };
const notFound = () =>
  new Response("Stored file not found.", { status: 404, headers });

export const handleAgentAssetDownload = async (
  request: Request,
  params: { itemId: string; assetId: string }
) => {
  const access = await authorizeAgentRequest(request, operation);
  if (access instanceof Response) {
    return access;
  }
  if (!access.read) {
    return new Response(readPermissionRequired, { status: 403, headers });
  }
  const parsed = downloadParams.safeParse(params);
  if (!parsed.success) {
    return notFound();
  }
  try {
    const { itemId, assetId } = parsed.data;
    const asset = await findCurrentItemAsset(access.ownerId, itemId, assetId);
    if (!asset) {
      return notFound();
    }
    const file = await findStoredFile(asset.id);
    if (!file) {
      return notFound();
    }
    const stream = await startStoredFileStream(file.stream());
    const response = originalAssetResponse(stream, asset.filename);
    response.headers.set("Content-Length", String(file.size));
    return response;
  } catch {
    logger.warn({ operation, code: "ASSET_READ_FAILED" });
    return new Response("Stored file temporarily unavailable.", {
      status: 503,
      headers,
    });
  }
};
