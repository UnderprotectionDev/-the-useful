import { z } from "zod";

import type { ContentDocument, ContentNode } from "./schema";
import { containsNodeType, originalText } from "./serialization";

const token =
  /(?<!\{)(?<escape>\\)?(?<literal>\{\{(?<name>[\p{L}_][\p{L}\p{N}_-]*(?: [\p{L}\p{N}_-]+)*)(?::(?<defaultValue>[^{}\r\n]*))?\}\})(?!\})/gu;

export const templateTokens = (source: string) =>
  [...source.matchAll(token)].flatMap(({ groups, index, 0: text }) =>
    groups?.name === undefined
      ? []
      : [
          {
            from: index,
            to: index + text.length,
            name: groups.name,
            defaultValue: groups.defaultValue,
            escaped: groups.escape !== undefined,
          },
        ]
  );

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

// Numbered in reading order, only when an Item has several templates.
export const templateTitle = (index: number, count: number) =>
  count === 1 ? "Fill template" : `Fill template · Text ${index + 1}`;

const unescapedVariables = function* unescapedVariables(
  source: string
): Generator<TemplateVariable> {
  for (const { groups } of source.matchAll(token)) {
    const { name, escape, defaultValue } = groups ?? {};
    if (name !== undefined && escape === undefined) {
      yield { name, defaultValue };
    }
  }
};

export const hasTemplateVariables = (source: string) =>
  unescapedVariables(source).next().done === false;

const readVariables = (source: string) => {
  const variables = new Map<string, TemplateVariable>();
  for (const variable of unescapedVariables(source)) {
    const { name } = variable;
    const previous = variables.get(name);
    if (!previous || previous.defaultValue === undefined) {
      variables.set(name, variable);
    }
  }
  return [...variables.values()];
};

export const excludedTemplateNodes: readonly ContentNode["type"][] = [
  "codeBlock",
  "file",
  "image",
  "linkBlock",
];

export const readTemplateTargets = ({
  doc,
}: ContentDocument): TemplateTarget[] => {
  const mixed = containsNodeType(doc, ...excludedTemplateNodes);
  const blocks = mixed ? doc.content : [doc];
  return blocks.flatMap((node, index) => {
    const source = originalText(
      node,
      mixed ? excludedTemplateNodes : undefined
    );
    const variables = readVariables(source);
    const blockIndex = node.type === "doc" ? null : index;
    return variables.length > 0 ? [{ blockIndex, source, variables }] : [];
  });
};

export const templateValues = (
  variables: readonly TemplateVariable[],
  entries: ReadonlyMap<string, string>
) =>
  new Map(
    variables.map(({ name, defaultValue }) => {
      const value = entries.get(name);
      return [
        name,
        value !== undefined && value.trim() !== "" ? value : defaultValue,
      ];
    })
  );

export const fillTemplate = (
  { source, variables }: TemplateTarget,
  entries: ReadonlyMap<string, string>
) => {
  const values = templateValues(variables, entries);
  return {
    values,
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

export const readTemplateDocumentVariables = ({ doc }: ContentDocument) =>
  readVariables(originalText(doc, excludedTemplateNodes));
