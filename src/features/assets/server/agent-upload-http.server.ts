import { z } from "zod";

import {
  captureFileCountLimit,
  captureFileSizeLimit,
  captureTotalFileSizeLimit,
  relativePath as relativePathSchema,
} from "@/features/assets/schemas";
import { authorizeAgentRequest } from "@/server/access/agent-http.server";
import { logger } from "@/server/logger.server";

import { stageAgentUpload } from "./agent-upload-batch.server";

const headers = { "Cache-Control": "no-store" };
const uploadLimit = captureTotalFileSizeLimit + 1024 * 1024;
const invalidPathCharacters = /[\p{Cc}\p{Cs}]/u;
const pathsSchema = z
  .array(relativePathSchema.refine((path) => !invalidPathCharacters.test(path)))
  .min(1)
  .max(captureFileCountLimit)
  .refine((paths) => new Set(paths).size === paths.length);
const filesSchema = z.array(z.file()).min(1).max(captureFileCountLimit);
const isMultipart = /^multipart\/form-data\s*;/iu;

const invalidUpload = () =>
  new Response(
    "Send one relative path per file in a complete multipart batch.",
    { status: 400, headers }
  );
const tooLarge = () =>
  new Response("Upload at most 25 MiB per file and 100 MiB per batch.", {
    status: 413,
    headers,
  });

const readUpload = async (request: Request) => {
  const contentType = request.headers.get("Content-Type");
  if (!request.body || contentType === null || !isMultipart.test(contentType)) {
    return invalidUpload();
  }
  if (Number(request.headers.get("Content-Length")) > uploadLimit) {
    return tooLarge();
  }
  let read = 0;
  const body = request.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        read += chunk.byteLength;
        if (read > uploadLimit) {
          controller.error(new RangeError("Upload exceeds the request limit"));
        } else {
          controller.enqueue(chunk);
        }
      },
    })
  );
  try {
    const form = await new Response(body, {
      headers: { "Content-Type": contentType },
    }).formData();
    const pathsPart = form.getAll("paths");
    const [manifest] = pathsPart;
    if (
      pathsPart.length !== 1 ||
      typeof manifest !== "string" ||
      [...form.keys()].some((key) => key !== "paths" && key !== "files")
    ) {
      return invalidUpload();
    }
    const paths = pathsSchema.safeParse(JSON.parse(manifest));
    const files = filesSchema.safeParse(form.getAll("files"));
    if (
      !(paths.success && files.success) ||
      paths.data.length !== files.data.length
    ) {
      return invalidUpload();
    }
    if (
      files.data.some((file) => file.size > captureFileSizeLimit) ||
      files.data.reduce((total, file) => total + file.size, 0) >
        captureTotalFileSizeLimit
    ) {
      return tooLarge();
    }
    return paths.data.flatMap((relativePath, index) => {
      const file = files.data[index];
      return file === undefined ? [] : [{ file, relativePath }];
    });
  } catch {
    return read > uploadLimit ? tooLarge() : invalidUpload();
  }
};

export const handleAgentUpload = async (request: Request) => {
  const access = await authorizeAgentRequest(request, "agent_upload");
  if (access instanceof Response) {
    return access;
  }
  if (!access.create) {
    return new Response("Forbidden", { status: 403, headers });
  }
  const entries = await readUpload(request);
  if (entries instanceof Response) {
    return entries;
  }
  try {
    const result = await stageAgentUpload(access, entries);
    if (result) {
      return Response.json(
        {
          uploadBatchId: result.uploadBatchId,
          attachments: result.attachments.map(
            ({ assetId, relativePath, kind, filename, mediaType, size }) => ({
              assetId,
              relativePath,
              kind,
              filename,
              mediaType,
              size,
            })
          ),
        },
        { status: 201, headers }
      );
    }
  } catch {
    logger.warn({ operation: "agent_upload", code: "UPLOAD_UNAVAILABLE" });
  }
  return new Response("File transfer failed. Retry the full upload batch.", {
    status: 503,
    headers,
  });
};
