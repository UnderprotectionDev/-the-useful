import type { DropzoneOptions } from "react-dropzone";
import { z } from "zod";

import {
  captureContentArray,
  captureContentLimit,
  captureFileSizeLimit,
  captureInput,
} from "@/features/items/schemas";
import type { CaptureContent, CaptureInput } from "@/features/items/schemas";

const codePattern =
  /^(?:\s*(?:```|~~~|import\s|export\s|(?:const|let|var|def|function|class)\s|#!))|[{};]\s*$/u;
const titleLimit = 120;

export type DraftContent = CaptureContent & {
  draftId: string;
  automatic?: boolean;
};
type DraftSource = NonNullable<CaptureInput["sources"]>[number] & {
  draftId: string;
};
export type CaptureDraft = Omit<CaptureInput, "content" | "sources"> & {
  content: DraftContent[];
  sources: DraftSource[];
};

export const captureDraftInput = z.preprocess(
  (value: CaptureDraft) => value,
  captureInput.extend({ content: captureContentArray })
);

export const classifyText = (text: string): CaptureContent => {
  const value = text.trim();
  try {
    const url = new URL(value);
    if (["http:", "https:"].includes(url.protocol) && !/\s/u.test(value)) {
      return { kind: "link", url: value };
    }
  } catch {
    // Non-URL clipboard content is kept as original text.
  }
  return codePattern.test(text)
    ? { kind: "code", text }
    : { kind: "text", text };
};

export const draftContent = (content: CaptureContent): DraftContent => ({
  ...content,
  draftId: crypto.randomUUID(),
});

export const captureDropzoneOptions = {
  multiple: true,
  noClick: true,
  noKeyboard: true,
  maxSize: captureFileSizeLimit,
  maxFiles: captureContentLimit,
} satisfies DropzoneOptions;

// react-dropzone sets `relativePath` to `./name` for loose files and to the
// dropped folder path (`/folder/name`) for directory entries.
const droppedPath = (file: File) => {
  const path = (
    "relativePath" in file && typeof file.relativePath === "string"
      ? file.relativePath
      : file.webkitRelativePath
  ).replace(/^\.?\//u, "");
  return path === "" || path === file.name ? undefined : path;
};

export const fileContent = (file: File): DraftContent =>
  draftContent({
    kind: file.type.startsWith("image/") ? "image" : "file",
    file,
    relativePath: droppedPath(file),
  });

export const captureDefaults = (
  value: string | File[],
  collectionId?: string
): CaptureDraft => {
  const content =
    typeof value === "string"
      ? [{ ...draftContent(classifyText(value)), automatic: true }]
      : value.map(fileContent);
  return {
    content,
    sources: [],
    notes: "",
    title: content[0] === undefined ? "" : deriveTitle(content[0]),
    collectionIds: collectionId === undefined ? [] : [collectionId],
  };
};

const dialogSelector =
  "[role='dialog']:not([data-slot='toast']), [role='alertdialog'], dialog[open]";

export const isEditing = (target: EventTarget | null) =>
  target instanceof Element &&
  Boolean(
    target.closest(
      `input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox'], ${dialogSelector}, form`
    )
  );

export const hasActiveDialog = () =>
  document.querySelector(dialogSelector) !== null;

export const deriveTitle = (content: DraftContent) => {
  if ("file" in content) {
    return content.file.name.slice(0, titleLimit);
  }
  const value = "url" in content ? content.url : content.text;
  return (value.trim().split(/\r?\n/u)[0] ?? "").slice(0, titleLimit);
};

export const isEmptyContent = (content: DraftContent) =>
  content.kind === "text" && content.automatic === true && content.text === "";
