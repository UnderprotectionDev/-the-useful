import type { DropzoneOptions } from "react-dropzone";
import { z } from "zod";

import {
  closingDialogSelector,
  dialogSelector,
} from "@/components/ui/dialog-state";
import { captureFileSizeLimit } from "@/features/assets/schemas";
import { deriveTitle, initialContent } from "@/features/items/content/draft";
import { captureContentLimit, captureInput } from "@/features/items/schemas";
import type { CaptureInput, DocumentCapture } from "@/features/items/schemas";

type DraftSource = NonNullable<CaptureInput["sources"]>[number] & {
  draftId: string;
};
export type CaptureDraft = Omit<CaptureInput, "content" | "sources"> & {
  sources: DraftSource[];
};
export interface CaptureDefaults {
  metadata: CaptureDraft;
  content: DocumentCapture;
}

export const captureDraftInput = z.preprocess(
  (value: CaptureDraft) => value,
  captureInput.omit({ content: true })
);

export const captureDropzoneOptions = {
  multiple: true,
  noClick: true,
  noKeyboard: true,
  maxSize: captureFileSizeLimit,
  maxFiles: captureContentLimit,
} satisfies DropzoneOptions;

export const captureDefaults = (
  value: string | File[],
  collectionId?: string
): CaptureDefaults => {
  const content = initialContent(value);
  return {
    content,
    metadata: {
      sources: [],
      notes: "",
      title: deriveTitle(content.document.doc.content[0]),
      collectionIds: collectionId === undefined ? [] : [collectionId],
    },
  };
};

export const isEditing = (target: EventTarget | null) =>
  target instanceof Element &&
  target.closest(closingDialogSelector) === null &&
  Boolean(
    target.closest(
      `input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox'], ${dialogSelector}, form`
    )
  );
