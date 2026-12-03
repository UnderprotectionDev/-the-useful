import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";

import {
  decodeOriginalText,
  isTextMediaType,
  textEncodingOf,
} from "@/features/assets/text-file";

const detectTextEncoding = (bytes: Uint8Array) => {
  const { encoding } = textEncodingOf(bytes);
  try {
    decodeOriginalText(bytes, encoding);
    return encoding;
  } catch {
    return null;
  }
};

export const inspectOriginalFile = async (bytes: Uint8Array) => {
  const sha256 = Bun.CryptoHasher.hash("sha256", bytes, "hex");
  const signature = await fileTypeFromBuffer(bytes).catch(() => null);
  const encoding =
    !signature || isTextMediaType(signature.mime)
      ? detectTextEncoding(bytes)
      : null;
  const mediaType =
    signature?.mime ??
    (encoding === null ? "application/octet-stream" : "text/plain");
  if (mediaType.startsWith("image/")) {
    try {
      const { width, height, format } = await sharp(bytes).metadata();
      if (format && width && height) {
        return {
          sha256,
          mediaType,
          encoding,
          width,
          height,
          kind: "image" as const,
        };
      }
    } catch {
      // Unsupported or unreadable raster formats remain original attachments.
    }
  }
  return {
    sha256,
    mediaType,
    encoding,
    width: null,
    height: null,
    kind: "file" as const,
  };
};
