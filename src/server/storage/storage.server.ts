import { S3Client } from "bun";
import { z } from "zod";

import { serverEnv } from "@/env.server";

// Original bytes live in a private Cloudflare R2 (S3-compatible) bucket, keyed
// by asset ID. The authenticated application streams them; the bucket is never
// public.
let client: S3Client | undefined;

const getConfig = () => {
  const {
    S3_ENDPOINT: endpoint,
    S3_BUCKET: bucket,
    S3_ACCESS_KEY_ID: accessKeyId,
    S3_SECRET_ACCESS_KEY: secretAccessKey,
  } = serverEnv;
  if (
    endpoint === undefined ||
    bucket === undefined ||
    accessKeyId === undefined ||
    secretAccessKey === undefined
  ) {
    return null;
  }
  return { endpoint, bucket, accessKeyId, secretAccessKey, region: "auto" };
};

const getClient = () => {
  const config = getConfig();
  return config ? (client ??= new S3Client(config)) : null;
};

const storageKey = (id: string) => z.uuid().parse(id);

export const isStorageConfigured = () => getClient() !== null;

const requireClient = () => {
  const storage = getClient();
  if (!storage) {
    throw new Error("Private storage is not configured");
  }
  return storage;
};

export const findStoredFile = async (id: string) => {
  const storage = requireClient();
  const file = storage.file(storageKey(id));
  try {
    const { size } = await file.stat();
    return { size, stream: () => file.stream() };
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === "NoSuchKey"
    ) {
      return null;
    }
    throw error;
  }
};

// Use a single GET to obtain the body and its size from the same response.
export const getStoredOriginal = async (id: string, signal: AbortSignal) => {
  const config = getConfig();
  if (!config) {
    throw new Error("Private storage is not configured");
  }
  // Bun takes the bucket from the S3 options; the URL supplies the key.
  const response = await fetch(`s3:///${storageKey(id)}`, {
    s3: config,
    signal,
    decompress: false,
    redirect: "error",
  });
  if (response.status === 404) {
    const error = await response.text();
    if (error.includes("<Code>NoSuchKey</Code>")) {
      return null;
    }
    throw new Error("Storage could not read an original file.");
  }
  if (response.status !== 200 || response.body === null) {
    await response.body?.cancel();
    throw new Error("Storage could not read an original file.");
  }
  const length = response.headers.get("content-length");
  return {
    stream: response.body,
    size: length === null ? null : Number(length),
  };
};

// Start the object GET before committing HTTP headers so an upstream failure
// can be reported as a temporary error. Subsequent chunks stream on demand.
export const startStoredFileStream = async (
  stream: ReadableStream<Uint8Array>
) => {
  const reader = stream.getReader();
  const first = await reader.read();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      if (first.done) {
        controller.close();
      } else {
        controller.enqueue(first.value);
      }
    },
    async pull(controller) {
      const chunk = await reader.read();
      if (chunk.done) {
        controller.close();
      } else {
        controller.enqueue(chunk.value);
      }
    },
    async cancel(reason) {
      await reader.cancel(reason);
    },
  });
};

export const openStoredFile = async (id: string) => {
  if (!(getClient() && z.uuid().safeParse(id).success)) {
    return null;
  }
  const file = await findStoredFile(id);
  return file?.stream() ?? null;
};

export const readStoredFilePrefix = async (id: string, limit: number) =>
  await requireClient().file(storageKey(id)).slice(0, limit).bytes();

export const storedFileSize = async (id: string) => {
  const file = await findStoredFile(id);
  if (!file) {
    throw new Error("Stored file is missing");
  }
  return file.size;
};

export const storeOriginalFile = async (id: string, bytes: Uint8Array) => {
  const storage = getClient();
  if (!storage) {
    throw new Error("Private storage is not configured");
  }
  const written = await storage.write(storageKey(id), bytes, {
    type: "application/octet-stream",
  });
  if (written !== bytes.byteLength) {
    throw new Error("Incomplete storage write");
  }
};

export const removeStoredFile = async (id: string) => {
  const storage = getClient();
  if (!storage) {
    throw new Error("Private storage is not configured");
  }
  await storage.delete(storageKey(id));
};
