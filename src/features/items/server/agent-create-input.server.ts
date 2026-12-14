import { z } from "zod";

import {
  captureContentLimit,
  captureInput,
  linkContent,
  relationshipInput,
  textContent,
  webUrl,
} from "@/features/items/schemas";

const unpairedSurrogate = /[\uD800-\uDFFF]/u;
const agentString = (schema: z.ZodType<string, string>) =>
  schema.refine(
    (value) => !unpairedSurrogate.test(value) && !value.includes("\0"),
    "Enter valid Unicode text without null characters."
  );
const agentAnnotation = agentString(z.string().trim().min(1).max(10_000));
const normalizedTags = z
  .array(agentString(z.string().trim().max(100)))
  .max(50)
  .transform((tags) => [...new Set(tags.filter((tag) => tag !== ""))]);

export const agentCreateItemInput = captureInput
  .pick({ itemType: true, allowDuplicate: true })
  .extend({
    title: agentString(captureInput.shape.title),
    content: z
      .array(
        z.discriminatedUnion("kind", [
          textContent
            .strict()
            .extend({ text: agentString(textContent.shape.text) }),
          linkContent.strict().extend({ url: agentString(webUrl) }),
          z.strictObject({
            kind: z.literal("attachment"),
            assetId: z.uuid(),
            alt: agentString(z.string().max(1024)).optional(),
          }),
        ])
      )
      .min(1)
      .max(captureContentLimit),
    collectionId: z.uuid().optional(),
    collectionIds: captureInput.shape.collectionIds.max(20).optional(),
    tags: normalizedTags.optional(),
    relationships: relationshipInput
      .omit({ sourceItemId: true })
      .strict()
      .array()
      .max(20)
      .optional(),
    uploadBatchId: z.uuid().optional(),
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
