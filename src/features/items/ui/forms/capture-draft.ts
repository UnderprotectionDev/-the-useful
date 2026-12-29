import type { DropzoneOptions } from "react-dropzone";
import { z } from "zod";

import {
  closingDialogSelector,
  dialogSelector,
} from "@/components/ui/dialog-state";
import { captureFileSizeLimit } from "@/features/assets/schemas";
import { deriveTitle, initialContent } from "@/features/items/content/draft";
import {
  captureContentLimit,
  captureInput,
  captureRequest,
} from "@/features/items/schemas";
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

export type CaptureRequest = z.input<typeof captureRequest>;
// The Item a draft starts from: the server records it as "derived from".
export type CaptureOrigin = Pick<
  CaptureRequest,
  "derivedFromItemId" | "templateSourceItemId"
>;

// What a save would refuse about the Content alone. The origin decides which
// limits apply, so the whole input is checked, with its other fields valid.
export const captureContentIssues = (
  content: unknown,
  origin: CaptureOrigin
) => {
  const result = captureRequest.safeParse({
    title: "Draft",
    collectionIds: [],
    content,
    ...origin,
  });
  return result.success ? [] : result.error.issues;
};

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
