// What a capture draft holds, read from the live editor document. A draft of
// one kind keeps the quick layout; anything mixed gets the full editor.
type CaptureKind =
  | "empty"
  | "link"
  | "text"
  | "code"
  | "image"
  | "file"
  | "mixed";

interface DraftNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown> | null;
  content?: DraftNode[];
}

export interface CaptureSummary {
  kind: CaptureKind;
  blocks: number;
  files: number;
  lines: number;
  filename?: string;
  url?: string;
  size?: number;
  codeUsage?: string;
  relativePath?: string;
}

const textOf = (node: DraftNode): string =>
  node.text ??
  (node.content ?? []).map(textOf).join(node.type === "doc" ? "\n" : "");

const isBlank = (node: DraftNode) =>
  node.type === "paragraph" && textOf(node).trim() === "";

const attribute = (node: DraftNode | undefined, name: string) => {
  const value = node?.attrs?.[name];
  return typeof value === "string" && value !== "" ? value : undefined;
};

const singleKinds = new Map<string, CaptureKind>([
  ["linkBlock", "link"],
  ["codeBlock", "code"],
  ["image", "image"],
  ["file", "file"],
]);

export const summarizeDraft = (doc: DraftNode | null | undefined) => {
  const blocks = (doc?.content ?? []).filter((node) => !isBlank(node));
  const files = blocks.filter(
    ({ type }) => type === "image" || type === "file"
  );
  const [first] = blocks;
  let kind: CaptureKind = "mixed";
  if (first === undefined) {
    kind = "empty";
  } else if (blocks.every(({ type }) => type === "paragraph")) {
    kind = "text";
  } else if (blocks.length === 1) {
    kind = singleKinds.get(first.type ?? "") ?? "mixed";
  }
  const code = blocks.find(({ type }) => type === "codeBlock");
  const located = blocks.find(
    (node) => attribute(node, "relativePath") !== undefined
  );
  const size = first?.attrs?.size;
  return {
    kind,
    blocks: blocks.length,
    files: files.length,
    lines: blocks
      .map((node) => textOf(node).split("\n").length)
      .reduce((total, count) => total + count, 0),
    filename: attribute(code, "filename") ?? attribute(first, "filename"),
    url: attribute(
      blocks.find(({ type }) => type === "linkBlock"),
      "url"
    ),
    size: typeof size === "number" ? size : undefined,
    codeUsage: attribute(code, "usage"),
    relativePath: attribute(located, "relativePath"),
  } satisfies CaptureSummary;
};

// "842 KB", "2.4 MB": decimal units, the way people read file sizes.
export const formatFileSize = (bytes: number) => {
  if (bytes < 1000) {
    return `${bytes} B`;
  }
  const megabytes = bytes >= 1_000_000;
  const value = bytes / (megabytes ? 1_000_000 : 1000);
  return `${new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(value)} ${megabytes ? "MB" : "KB"}`;
};

export const sourceHost = (url: string | undefined) =>
  URL.parse(url ?? "")?.hostname.replace(/^www\./u, "");

// "radix-ui.com/primitives/docs/…": the URL without its scheme.
export const bareUrl = (url: string) =>
  url.replace(/^https?:\/\/(?:www\.)?/u, "");
