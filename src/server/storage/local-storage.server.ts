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
