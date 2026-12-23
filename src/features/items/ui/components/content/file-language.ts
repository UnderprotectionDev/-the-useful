// Display names for common text file extensions.
export const languageNames = new Map([
  ["js", "JavaScript"],
  ["md", "Markdown"],
  ["markdown", "Markdown"],
  ["py", "Python"],
  ["sh", "Shell"],
  ["ts", "TypeScript"],
]);

// Names for design files whose extension alone says little.
const fileKinds = new Map([
  ["fig", "Figma"],
  ["sketch", "Sketch"],
]);

// "Figma" or "PDF"; empty for a filename without an extension.
export const fileKind = (filename: string) => {
  const extension = filename.includes(".")
    ? (filename.split(".").at(-1) ?? "").toLowerCase()
    : "";
  return fileKinds.get(extension) ?? extension.toUpperCase();
};
