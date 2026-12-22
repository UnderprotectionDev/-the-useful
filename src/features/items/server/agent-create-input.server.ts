import { z } from "zod";

import {
  captureContentLimit,
  captureInput,
  captureTag,
  codeContent,
  linkContent,
  relationshipInput,
  tagList,
  textContent,
} from "@/features/items/schemas";
import { inputText } from "@/lib/input-text";

export const agentAnnotation = inputText.trim().min(1).max(10_000);

// One or two sentences shown under the Item title.
export const agentSummary = inputText.trim().min(1).max(1000);

export const agentCreateItemInput = captureInput
  .pick({ itemType: true, allowDuplicate: true })
  .extend({
    title: captureInput.shape.title,
    content: z
      .array(
        z.discriminatedUnion("kind", [
          textContent.strict().extend({
            // Markdown is opt-in; plain text keeps its exact characters.
            format: z.literal("markdown").optional(),
          }),
          codeContent.strict(),
          linkContent.strict(),
          z.strictObject({
            kind: z.literal("attachment"),
            assetId: z.uuid(),
            alt: inputText.max(1024).optional(),
          }),
        ])
      )
      .min(1)
      .max(captureContentLimit),
    collectionId: z.uuid().optional(),
    collectionIds: captureInput.shape.collectionIds.max(20).optional(),
    tags: tagList(captureTag).optional(),
    sources: captureInput.shape.sources,
    relationships: relationshipInput
      .omit({ sourceItemId: true })
      .strict()
      .array()
      .max(20)
      .optional(),
    uploadBatchId: z.uuid().optional(),
    summary: agentSummary.optional(),
    agentDescription: agentAnnotation.optional(),
    agentObservation: agentAnnotation.optional(),
  })
  .strict()
  .refine(
    ({ collectionId, collectionIds }) =>
      collectionId === undefined || collectionIds === undefined,
    "Select Collections with either collectionId or collectionIds."
  );

export type AgentCreateContent = z.output<
  typeof agentCreateItemInput
>["content"];
