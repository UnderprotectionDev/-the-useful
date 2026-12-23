// Collection package entry names follow the Collection and Item names but must
// be valid on Windows, macOS and Linux file systems.
// oxlint-disable-next-line eslint/no-control-regex -- Control characters are invalid in entry names.
const unsafe = /[\u0000-\u001F\u007F"*/:<>?\\|]/gu;
const windowsDevice = /^(?:con|prn|aux|nul|com\d|lpt\d)$/iu;
const maxLength = 100;
const maxBytes = 255;
const segmenter = new Intl.Segmenter();
const encoder = new TextEncoder();

const truncate = (value: string, byteLimit: number) => {
  let result = "";
  let bytes = 0;
  let count = 0;
  for (const { segment } of segmenter.segment(value)) {
    bytes += encoder.encode(segment).byteLength;
    if (bytes > byteLimit || count === maxLength) {
      break;
    }
    result += segment;
    count += 1;
  }
  return result.trim().replace(/[. ]+$/u, "");
};

export const packageEntryName = (name: string) => {
  const readable = truncate(
    name
      .normalize("NFC")
      .replaceAll(unsafe, "-")
      .replaceAll(/\s+/gu, " ")
      .trim(),
    maxBytes
  )
    // A leading dot would hide the entry.
    .replace(/^\./u, "_");
  if (readable === "") {
    return "Untitled";
  }
  return windowsDevice.test(readable) ? `${readable}_` : readable;
};

// Names entries of one folder in call order. Case-insensitive file systems
// treat `Notes` and `notes` as the same entry, so later entries get ` (2)`,
// ` (3)`, … before their extension.
export const folderNames = (reserved: string[] = []) => {
  const taken = new Set(reserved.map((name) => name.toLowerCase()));
  return (base: string, extension: string) => {
    const withSuffix = (suffix: string) => {
      const fitted = truncate(
        base,
        maxBytes - encoder.encode(suffix).byteLength
      );
      const stem = fitted === "" ? "Untitled" : fitted;
      return `${windowsDevice.test(stem) ? `${stem}_` : stem}${suffix}`;
    };
    let name = withSuffix(extension);
    for (let copy = 2; taken.has(name.toLowerCase()); copy += 1) {
      name = withSuffix(` (${copy})${extension}`);
    }
    taken.add(name.toLowerCase());
    return name;
  };
};
