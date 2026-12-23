import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { asset } from "@/db/schema/assets";
import { getOwner } from "@/server/access/owner.server";
import { openStoredFile } from "@/server/storage/storage.server";

import { deriveImage } from "./derived-image.server";
import { hasValidatedImageMetadata } from "./validated-image.server";

const privateHeaders = { "Cache-Control": "private, no-store" };
// An asset ID never gets new bytes, so the browser may keep on-screen copies.
// It asks before every use: the owner is checked again and an unchanged copy
// is answered without reading storage. Change the tag with the derived sizes.
const screenTag = '"screen-copy-1"';
const screenHeaders = {
  "Cache-Control": "private, no-cache",
  ETag: screenTag,
};
const holdsScreenCopy = (request: Request) =>
  request.headers.get("If-None-Match")?.includes(screenTag) === true;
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
  inlineMediaType?: string,
  cacheHeaders: Record<string, string> = privateHeaders
) =>
  new Response(file, {
    headers: {
      ...cacheHeaders,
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
  const derived = view === "thumbnail" || view === "screen" ? view : null;
  const { mediaType } = metadata;
  // Thumbnails also cover formats that browsers cannot show themselves.
  const inline = view === "inline" || view === "screen";
  if (
    (inline || derived !== null) &&
    (!hasValidatedImageMetadata(metadata) ||
      (inline && !inlineImageTypes.has(mediaType ?? "")))
  ) {
    return new Response("Preview unavailable", {
      status: 415,
      headers: privateHeaders,
    });
  }
  if (derived !== null && holdsScreenCopy(request)) {
    return new Response(null, { status: 304, headers: screenHeaders });
  }
  const file = await openStoredFile(id.data);
  if (!file) {
    return new Response("Not found", { status: 404, headers: privateHeaders });
  }
  const original = (body: ReadableStream, headers?: Record<string, string>) =>
    originalAssetResponse(
      body,
      metadata.filename,
      inline ? (mediaType ?? undefined) : undefined,
      headers
    );
  if (derived === null) {
    return original(file);
  }
  try {
    const stored = await new Response(file).arrayBuffer();
    const image = await deriveImage(stored, derived);
    return image === null
      ? original(new Blob([stored]).stream(), screenHeaders)
      : new Response(image, {
          headers: {
            ...screenHeaders,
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
};
