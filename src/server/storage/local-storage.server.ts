import path from "node:path";

import { z } from "zod";

export const openStoredFile = async (directory: string, id: string) => {
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) {
    return null;
  }
  const file = Bun.file(path.join(directory, parsed.data));
  return (await file.exists()) ? file : null;
};

export const storeOriginalFile = async (
  directory: string,
  id: string,
  bytes: Uint8Array
) => {
  const key = z.uuid().parse(id);
  const written = await Bun.write(path.join(directory, key), bytes);
  if (written !== bytes.byteLength) {
    throw new Error("Incomplete storage write");
  }
};

export const removeStoredFile = async (directory: string, id: string) => {
  const key = z.uuid().parse(id);
  const file = Bun.file(path.join(directory, key));
  if (await file.exists()) {
    await file.delete();
  }
};
