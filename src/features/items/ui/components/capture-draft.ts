import type { CaptureInput } from "@/features/items/schemas";

const codePattern =
  /^(?:\s*(?:```|~~~|import\s|export\s|(?:const|let|var|def|function|class)\s|#!))|[{};]\s*$/u;
const titleLimit = 120;

export const classifyText = (text: string): CaptureInput["content"] => {
  const value = text.trim();
  try {
    const url = new URL(value);
    if (["http:", "https:"].includes(url.protocol) && !/\s/u.test(value)) {
      return { kind: "link", url: value };
    }
  } catch {
    // Non-URL clipboard content is kept as original text.
  }
  return { kind: codePattern.test(text) ? "code" : "text", text };
};

export const captureDefaults = (
  value: string | File,
  collectionId?: string
): CaptureInput => {
  const content =
    typeof value === "string"
      ? classifyText(value)
      : {
          kind: value.type.startsWith("image/")
            ? ("image" as const)
            : ("file" as const),
          file: value,
        };
  const title =
    typeof value === "string"
      ? (value.trim().split(/\r?\n/u)[0] ?? "")
      : value.name;
  return {
    content,
    title: title.slice(0, titleLimit),
    collectionIds: collectionId === undefined ? [] : [collectionId],
  };
};

export const isEditing = (target: EventTarget | null) =>
  target instanceof Element &&
  Boolean(
    target.closest(
      "input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox'], [role='dialog']:not([data-slot='toast']), [role='alertdialog'], dialog[open], form"
    )
  );

export const hasActiveDialog = () =>
  document.querySelector(
    "[role='dialog']:not([data-slot='toast']), [role='alertdialog'], dialog[open]"
  ) !== null;
