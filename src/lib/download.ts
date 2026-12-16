import { createClientOnlyFn } from "@tanstack/react-start";

export const downloadFile = createClientOnlyFn(
  async (path: string, filename: string) => {
    const { downloadFile: download } = await import("./download.client");
    await download(path, filename);
  }
);
