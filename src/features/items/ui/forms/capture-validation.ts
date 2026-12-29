import { z } from "zod";

import { captureRequest } from "@/features/items/capture-request";
import { captureInput } from "@/features/items/schemas";

import type { CaptureDraft } from "./capture-draft";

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
