import { S3Client } from "bun";
import { z } from "zod";

import { serverEnv } from "@/env.server";

// Original bytes live in a private Cloudflare R2 (S3-compatible) bucket, keyed
// by asset ID. The authenticated application streams them; the bucket is never
// public.
let client: S3Client | undefined;

const getClient = () => {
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
  client ??= new S3Client({
    endpoint,
    bucket,
    accessKeyId,
    secretAccessKey,
    region: "auto",
  });
  return client;
};

const storageKey = (id: string) => z.uuid().parse(id);

export const isStorageConfigured = () => getClient() !== null;

export const openStoredFile = async (id: string) => {
  const storage = getClient();
  const parsed = z.uuid().safeParse(id);
  if (!(storage && parsed.success)) {
    return null;
  }
  const file = storage.file(parsed.data);
  return (await file.exists()) ? file.stream() : null;
};

export const storedFileSize = async (id: string) => {
  const storage = getClient();
  if (!storage) {
    throw new Error("Private storage is not configured");
  }
  const metadata = await storage.stat(storageKey(id));
  return metadata.size;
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
