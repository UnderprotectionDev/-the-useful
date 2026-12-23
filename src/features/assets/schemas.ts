import { z } from "zod";

import { inputText } from "@/lib/input-text";

export const captureFileSizeLimit = 25 * 1024 * 1024;
export const captureTotalFileSizeLimit = 100 * 1024 * 1024;
export const captureFileCountLimit = 20;
// The longest edge of the copy served for reading an image on a page.
export const screenImageLimit = 1600;

export const captureFile = z
  .file()
  .max(captureFileSizeLimit, "Each file must be at most 25 MiB.")
  .refine(
    (file) => inputText.safeParse(file.name).success,
    "Enter a valid filename."
  );

export const relativePath = inputText
  .max(4096)
  .refine(
    (value) =>
      !value.includes("\\") &&
      !value.includes(":") &&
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
