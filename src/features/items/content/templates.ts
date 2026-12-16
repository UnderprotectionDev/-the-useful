import { z } from "zod";

import type { ContentDocument, ContentNode } from "./schema";
import { containsNodeType, originalText } from "./serialization";

const token =
  /(?<!\{)(?<escape>\\)?(?<literal>\{\{(?<name>[\p{L}_][\p{L}\p{N}_-]*(?: [\p{L}\p{N}_-]+)*)(?::(?<defaultValue>[^{}\r\n]*))?\}\})(?!\})/gu;
const trailingToken = new RegExp(`${token.source}$`, "u");

export const endsInTemplateToken = (text: string) => trailingToken.test(text);

const templateVariable = z.object({
  name: z.string().min(1),
  defaultValue: z.string().optional(),
});
type TemplateVariable = z.infer<typeof templateVariable>;

export const templateTarget = z.object({
  blockIndex: z.int().nonnegative().nullable(),
  source: z.string(),
  variables: templateVariable.array().nonempty(),
});

export type TemplateTarget = z.infer<typeof templateTarget>;

const readVariables = (source: string) => {
  const variables = new Map<string, TemplateVariable>();
  for (const { groups } of source.matchAll(token)) {
    const { name, escape, defaultValue } = groups ?? {};
    if (escape !== undefined || name === undefined) {
      continue;
    }
    const previous = variables.get(name);
    if (!previous || previous.defaultValue === undefined) {
      variables.set(name, { name, defaultValue });
    }
  }
  return [...variables.values()];
};

const isTemplateText = (node: ContentNode) =>
  !containsNodeType(node, "codeBlock", "file", "image", "linkBlock");

export const readTemplateTargets = ({
  doc,
}: ContentDocument): TemplateTarget[] => {
  const blocks = isTemplateText(doc) ? [doc] : doc.content;
  return blocks.flatMap((node, index) => {
    if (node.type !== "doc" && !isTemplateText(node)) {
      return [];
    }
    const source = originalText(node);
    const variables = readVariables(source);
    const blockIndex = node.type === "doc" ? null : index;
    return variables.length > 0 ? [{ blockIndex, source, variables }] : [];
  });
};

export const fillTemplate = (
  { source, variables }: TemplateTarget,
  entries: ReadonlyMap<string, string>
) => {
  const values = new Map(
    variables.map(({ name, defaultValue }) => {
      const value = entries.get(name);
      return [
        name,
        value !== undefined && value.trim() !== "" ? value : defaultValue,
      ];
    })
  );
  return {
    complete: ![...values.values()].includes(undefined),
    output: source.replaceAll(
      token,
      (
        match: string,
        escaped: string | undefined,
        literal: string,
        name: string
      ) => (escaped === undefined ? (values.get(name) ?? match) : literal)
    ),
  };
};
