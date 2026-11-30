import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { asset } from "@/db/schema/assets";
import { serverEnv } from "@/env.server";
import { getOwner } from "@/server/access/owner.server";
import { openStoredFile } from "@/server/storage/local-storage.server";

const privateHeaders = { "Cache-Control": "private, no-store" };

export const downloadAsset = async (request: Request, assetId: string) => {
  const owner = await getOwner(request.headers);
  if (!owner) {
    return new Response("Unauthorized", {
      status: 401,
      headers: privateHeaders,
    });
  }
  const id = z.uuid().safeParse(assetId);
  const db = getDatabase();
  const directory = serverEnv.PRIVATE_STORAGE_DIR;
  if (!(db && directory !== undefined && id.success)) {
    return new Response("Not found", { status: 404, headers: privateHeaders });
  }
  const [metadata] = await db
    .select({ filename: asset.filename })
    .from(asset)
    .where(and(eq(asset.id, id.data), eq(asset.ownerId, owner.id)))
    .limit(1);
  const file = metadata && (await openStoredFile(directory, id.data));
  if (!file) {
    return new Response("Not found", { status: 404, headers: privateHeaders });
  }
  return new Response(file, {
    headers: {
      ...privateHeaders,
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(metadata.filename)}`,
      "X-Content-Type-Options": "nosniff",
    },
  });
};
