import { decodeOriginalText, textEncodingOf } from "@/features/assets/public";

export const readOriginalText = async (
  assetId: string,
  signal: AbortSignal
) => {
  const response = await fetch(`/api/assets/${assetId}`, { signal });
  if (!response.ok) {
    throw new Error("Unable to load original file.");
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  const { encoding, bom } = textEncodingOf(bytes);
  return {
    text: decodeOriginalText(bytes.subarray(bom), encoding, true),
    encoding,
    bom: bytes.slice(0, bom),
  };
};
