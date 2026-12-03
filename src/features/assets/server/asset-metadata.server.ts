import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";

import {
  decodeOriginalText,
  isTextMediaType,
} from "@/features/assets/text-file";

const detectTextEncoding = (bytes: Uint8Array) => {
  let encoding = "utf-8";
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    encoding = "utf-16le";
  } else if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    encoding = "utf-16be";
  }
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
