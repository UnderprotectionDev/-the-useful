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
  webUrl,
} from "@/features/items/schemas";

const unpairedSurrogate = /[\uD800-\uDFFF]/u;
const isValidAgentText = (value: string) =>
  !unpairedSurrogate.test(value) && !value.includes("\0");
export const invalidAgentText =
  "Enter valid Unicode text without null characters.";
const agentString = (schema: z.ZodType<string, string>) =>
  schema.refine(isValidAgentText, invalidAgentText);
export const agentAnnotation = agentString(
  z.string().trim().min(1).max(10_000)
);

// One or two sentences shown under the Item title.
export const agentSummary = agentString(z.string().trim().min(1).max(1000));

export const hasValidAgentText = (sources: object[]) =>
  sources.every((source) => Object.values(source).every(isValidAgentText));

export const agentCreateItemInput = captureInput
  .pick({ itemType: true, allowDuplicate: true })
  .extend({
    title: agentString(captureInput.shape.title),
    content: z
      .array(
        z.discriminatedUnion("kind", [
          textContent.strict().extend({
            text: agentString(textContent.shape.text),
            // Markdown is opt-in; plain text keeps its exact characters.
            format: z.literal("markdown").optional(),
          }),
          codeContent.strict().extend({
            text: agentString(codeContent.shape.text),
            language: agentString(
              codeContent.shape.language.unwrap()
            ).optional(),
            filename: agentString(
              codeContent.shape.filename.unwrap()
            ).optional(),
            usage: agentString(codeContent.shape.usage.unwrap()).optional(),
          }),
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
    tags: tagList(agentString(captureTag)).optional(),
    sources: captureInput.shape.sources.refine(
      (sources) => hasValidAgentText(sources ?? []),
      invalidAgentText
    ),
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
