import { z } from "zod";

export const captureFileSizeLimit = 25 * 1024 * 1024;
export const captureTotalFileSizeLimit = 100 * 1024 * 1024;
export const captureFileCountLimit = 20;

export const relativePath = z
  .string()
  .max(4096)
  .refine(
    (value) =>
      !value.includes("\\") &&
      !value.includes(":") &&
      !value.includes("\0") &&
      value
        .split("/")
        .every(
          (segment) => segment !== "" && segment !== "." && segment !== ".."
        ),
    "Enter a relative file path."
  );

export interface PreparedAsset {
  assetId: string;
  filename: string;
  size: number;
  mediaType: string;
  kind: "image" | "file";
  sha256: string;
  encoding: string | null;
  width: number | null;
  height: number | null;
}

export interface UploadedAttachment extends PreparedAsset {
  relativePath: string;
}
