import type { StoredContent } from "@/features/items/schemas";

import type { ContentNode } from "./schema";
import { contentDocument } from "./validation";

export const legacyNode = (entry: StoredContent): ContentNode => {
  switch (entry.kind) {
    case "text": {
      return {
        type: "paragraph",
        content: [{ type: "text", text: entry.text }],
      };
    }
    case "code": {
      return {
        type: "codeBlock",
        attrs: {
          ...(entry.language === undefined ? {} : { language: entry.language }),
          ...(entry.filename === undefined ? {} : { filename: entry.filename }),
          ...(entry.usage === undefined ? {} : { usage: entry.usage }),
        },
        content: [{ type: "text", text: entry.text }],
      };
    }
    case "link": {
      return { type: "linkBlock", attrs: { url: entry.url } };
    }
    case "image":
    case "file": {
      const { kind, relativePath, ...attrs } = entry;
      return {
        type: kind,
        attrs: {
          ...attrs,
          ...(relativePath === undefined ? {} : { relativePath }),
        },
      };
    }
    default: {
      throw new Error("Unsupported legacy Content.");
    }
  }
};

export const fromLegacyContent = (entries: StoredContent[]) =>
  contentDocument.parse({
    version: 1,
    doc: { type: "doc", content: entries.map(legacyNode) },
  });
