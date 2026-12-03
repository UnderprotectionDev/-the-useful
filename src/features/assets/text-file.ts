export const isTextMediaType = (mediaType: string) =>
  mediaType.startsWith("text/") ||
  (mediaType.startsWith("application/") &&
    (mediaType === "application/xml" ||
      mediaType === "application/json" ||
      mediaType.endsWith("+xml") ||
      mediaType.endsWith("+json")));

export const decodeOriginalText = (
  bytes: Uint8Array,
  encoding: string,
  ignoreBOM = false
) => {
  const text = new TextDecoder(encoding, { fatal: true, ignoreBOM }).decode(
    bytes
  );
  // Permit common whitespace, not arbitrary binary controls.
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    if (
      (code < 32 && ![9, 10, 12, 13].includes(code)) ||
      (code >= 127 && code <= 159)
    ) {
      throw new Error("Unsupported text control character.");
    }
  }
  return text;
};
