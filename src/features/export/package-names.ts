// Collection package entry names follow the Collection and Item names but must
// be valid on Windows, macOS and Linux file systems.
// oxlint-disable-next-line eslint/no-control-regex -- Control characters are invalid in entry names.
const unsafe = /[\u0000-\u001F\u007F"*/:<>?\\|]/gu;
const windowsDevice = /^(?:con|prn|aux|nul|com\d|lpt\d)$/iu;
const maxLength = 100;

export const packageEntryName = (name: string) => {
  const graphemes = new Intl.Segmenter().segment(
    name.normalize("NFC").replaceAll(unsafe, "-").replaceAll(/\s+/gu, " ")
  );
  const readable = Array.from(graphemes, ({ segment }) => segment)
    .slice(0, maxLength)
    .join("")
    .trim()
    .replace(/[. ]+$/u, "")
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
    let name = `${base}${extension}`;
    for (let copy = 2; taken.has(name.toLowerCase()); copy += 1) {
      name = `${base} (${copy})${extension}`;
    }
    taken.add(name.toLowerCase());
    return name;
  };
};
