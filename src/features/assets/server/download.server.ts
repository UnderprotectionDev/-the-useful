import { and, eq } from "drizzle-orm";
import sharp from "sharp";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { asset } from "@/db/schema/assets";
import { getOwner } from "@/server/access/owner.server";
import { openStoredFile } from "@/server/storage/storage.server";

import { hasValidatedImageMetadata } from "./validated-image.server";

const privateHeaders = { "Cache-Control": "private, no-store" };
// Inline rendering is restricted to browser-displayable, validated raster images.
// Untrusted documents and active formats remain attachments.
const inlineImageTypes = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
  "image/bmp",
]);

export const originalAssetResponse = (
  file: ReadableStream,
  filename: string,
  inlineMediaType?: string
) =>
  new Response(file, {
    headers: {
      ...privateHeaders,
      "Content-Type": inlineMediaType ?? "application/octet-stream",
      "Content-Disposition": `${inlineMediaType === undefined ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'",
    },
  });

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
  if (!(db && id.success)) {
    return new Response("Not found", { status: 404, headers: privateHeaders });
  }
  const [metadata] = await db
    .select({
      filename: asset.filename,
      mediaType: asset.mediaType,
      width: asset.width,
      height: asset.height,
    })
    .from(asset)
    .where(and(eq(asset.id, id.data), eq(asset.ownerId, owner.id)))
    .limit(1);
  if (!metadata) {
    return new Response("Not found", { status: 404, headers: privateHeaders });
  }
  const view = new URL(request.url).searchParams.get("view");
  const inline = view === "inline";
  const thumbnail = view === "thumbnail";
  const { mediaType } = metadata;
  if (
    (inline || thumbnail) &&
    (!hasValidatedImageMetadata(metadata) ||
      (inline && !inlineImageTypes.has(mediaType ?? "")))
  ) {
    return new Response("Preview unavailable", {
      status: 415,
      headers: privateHeaders,
    });
  }
  const file = await openStoredFile(id.data);
  if (!file) {
    return new Response("Not found", { status: 404, headers: privateHeaders });
  }
  if (thumbnail) {
    try {
      // Derive a bounded preview in memory, leaving the immutable stored
      // original and all original-download behavior untouched.
      const original = await new Response(file).arrayBuffer();
      const bytes = await sharp(original)
        .autoOrient()
        .resize({
          width: 480,
          height: 320,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp()
        .toBuffer();
      return new Response(new Uint8Array(bytes), {
        headers: {
          ...privateHeaders,
          "Content-Type": "image/webp",
          "X-Content-Type-Options": "nosniff",
          "Content-Security-Policy": "sandbox; default-src 'none'",
        },
      });
    } catch {
      return new Response("Preview unavailable", {
        status: 415,
        headers: privateHeaders,
      });
    }
  }
  return originalAssetResponse(
    file,
    metadata.filename,
    inline ? (mediaType ?? undefined) : undefined
  );
};
