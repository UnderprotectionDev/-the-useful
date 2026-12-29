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

const excludedTemplateNodes: readonly ContentNode["type"][] = [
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

const templateValues = (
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

type TextNode = Extract<ContentNode, { type: "text" }>;

type TemplateReplacement = (
  name: string,
  block: boolean,
  marker: TextNode
) => string | TextNode | undefined;

const projectInlineTemplate = (
  node: Extract<ContentNode, { type: "paragraph" | "heading" }>,
  content: ContentNode[],
  replacement: TemplateReplacement
) => {
  const source = originalText(node);
  const matches = templateTokens(source);
  if (matches.length === 0) {
    return content;
  }

  let offset = 0;
  let matchIndex = 0;
  let literalFrom: number | undefined;
  return content.flatMap((child): ContentNode[] => {
    const start = offset;
    offset += originalText(child).length;
    if (child.type !== "text") {
      return [child];
    }

    const parts: TextNode[] = [];
    let cursor = start;
    let text = "";
    const keep = (from: number, to: number) => {
      if (to > from) {
        text += child.text.slice(from - start, to - start);
      }
    };
    const flush = () => {
      if (text !== "") {
        parts.push({ ...child, text });
        text = "";
      }
    };

    for (
      let match = matches[matchIndex];
      match && match.from < offset;
      match = matches[matchIndex]
    ) {
      keep(cursor, match.from);
      // A spanning token calls the replacement only where its first character lives.
      if (match.from >= start) {
        literalFrom = undefined;
        if (match.escaped) {
          literalFrom = match.from + 1;
        } else {
          const value = replacement(
            match.name,
            node.type === "paragraph" &&
              match.from === 0 &&
              match.to === source.length,
            {
              type: "text",
              text: child.text.slice(match.from - start, match.to - start),
            }
          );
          if (value === undefined) {
            literalFrom = match.from;
          } else if (typeof value === "string") {
            text += value;
          } else {
            flush();
            parts.push(value);
          }
        }
      }
      if (literalFrom !== undefined) {
        keep(Math.max(start, literalFrom), Math.min(offset, match.to));
      }
      cursor = match.to;
      if (cursor > offset) {
        break;
      }
      matchIndex += 1;
    }
    keep(cursor, offset);
    flush();
    return parts;
  });
};

export const projectTemplateDocument = (
  document: ContentDocument,
  replacement: TemplateReplacement
): ContentDocument => {
  const project = (node: ContentNode): ContentNode => {
    if (
      excludedTemplateNodes.includes(node.type) ||
      !("content" in node) ||
      !node.content
    ) {
      return node;
    }
    if (node.type === "paragraph" || node.type === "heading") {
      return {
        ...node,
        content: projectInlineTemplate(node, node.content, replacement),
      };
    }
    return { ...node, content: node.content.map(project) };
  };
  return {
    ...document,
    doc: { ...document.doc, content: document.doc.content.map(project) },
  };
};

export const fillTemplateDocument = (
  document: ContentDocument,
  entries: ReadonlyMap<string, string>
): ContentDocument => {
  const source = originalText(document.doc, excludedTemplateNodes);
  const values = templateValues(readVariables(source), entries);
  return projectTemplateDocument(document, (name) => values.get(name));
};
