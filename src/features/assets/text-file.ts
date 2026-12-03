export const isTextMediaType = (mediaType: string) =>
  mediaType.startsWith("text/") ||
  (mediaType.startsWith("application/") &&
    (mediaType === "application/xml" ||
      mediaType === "application/json" ||
      mediaType.endsWith("+xml") ||
      mediaType.endsWith("+json")));

// Byte order mark detection shared by upload inspection and source editing.
export const textEncodingOf = (bytes: Uint8Array) => {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { encoding: "utf-16le", bom: 2 } as const;
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { encoding: "utf-16be", bom: 2 } as const;
  }
  return {
    encoding: "utf-8",
    bom: bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0,
  } as const;
};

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
