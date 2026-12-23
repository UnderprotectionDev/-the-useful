import { screenImageLimit } from "@/features/assets/schemas";

export interface ImageSize {
  width: number;
  height: number;
}

// The original's displayed dimensions, given a loaded copy of it. Stored
// dimensions ignore EXIF orientation; every served copy applies it.
export const originalImageSize = (
  { naturalWidth, naturalHeight }: HTMLImageElement,
  stored: ImageSize | undefined
): ImageSize | null => {
  if (naturalWidth === 0 || naturalHeight === 0) {
    return null;
  }
  if (stored) {
    const rotated =
      naturalWidth !== naturalHeight &&
      naturalWidth > naturalHeight !== stored.width > stored.height;
    return rotated
      ? { width: stored.height, height: stored.width }
      : { width: stored.width, height: stored.height };
  }
  // Without stored dimensions, a copy at the limit may have been reduced.
  return Math.max(naturalWidth, naturalHeight) < screenImageLimit
    ? { width: naturalWidth, height: naturalHeight }
    : null;
};
