import sharp from "sharp";

import { screenImageLimit } from "@/features/assets/schemas";

const bounds = {
  thumbnail: { width: 480, height: 320 },
  screen: { width: screenImageLimit, height: screenImageLimit },
};

// Re-encoding a smaller file would lose detail without saving much.
const originalByteLimit = 512 * 1024;

// Derives a bounded copy in memory, leaving the immutable stored original
// untouched. Null means the page should show the original: the image is already
// small, or is animated and has no still screen copy.
export const deriveImage = async (
  original: ArrayBuffer,
  view: keyof typeof bounds
) => {
  const image = sharp(original);
  if (view === "screen") {
    const { width, height, pages = 1 } = await image.metadata();
    const small =
      Math.max(width, height) <= screenImageLimit &&
      original.byteLength <= originalByteLimit;
    if (small || pages > 1) {
      return null;
    }
  }
  const bytes = await image
    .autoOrient()
    .resize({ ...bounds[view], fit: "inside", withoutEnlargement: true })
    .webp()
    .toBuffer();
  return new Uint8Array(bytes);
};
