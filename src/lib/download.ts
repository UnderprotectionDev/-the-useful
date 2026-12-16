import { createClientOnlyFn } from "@tanstack/react-start";

export const downloadOriginal = createClientOnlyFn(
  async (path: string, filename: string) => {
    const { downloadOriginal: download } = await import("./download.client");
    await download(path, filename);
  }
);
