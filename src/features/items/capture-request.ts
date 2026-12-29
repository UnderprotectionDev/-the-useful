import { z } from "zod";

import { explicitLinks } from "./content/serialization";
import {
  captureContentArray,
  captureInput,
  contentLimitMessage,
  draftFileMessage,
  templateDocumentCapture,
  uploadsEveryFile,
  withinContentLimit,
} from "./schemas";

// What the server accepts. The template an Item is created from decides whether
// the Content entry limit applies and whether stored files can be referenced, so
// those rules sit on the whole request.
export const captureRequest = captureInput
  .extend({
    templateSourceItemId: z.uuid().optional(),
    // Link blocks kept from the template, as zero-based positions among all link
    // blocks of the document in reading order. They do not become Sources.
    inheritedLinkIndexes: z
      .array(z.number().int().nonnegative())
      .refine(
        (indexes) => new Set(indexes).size === indexes.length,
        "Link positions must be unique."
      )
      .optional(),
    content: z.union([
      templateDocumentCapture,
      captureContentArray.element,
      captureContentArray,
    ]),
  })
  .refine(
    ({ templateSourceItemId, content }) =>
      templateSourceItemId !== undefined ||
      !("document" in content) ||
      withinContentLimit(content),
    { path: ["content"], message: contentLimitMessage }
  )
  .refine(
    ({ derivedFromItemId, templateSourceItemId }) =>
      derivedFromItemId === undefined || templateSourceItemId === undefined,
    {
      path: ["templateSourceItemId"],
      message: "Create the Item from one source Item.",
    }
  )
  .refine(
    ({ templateSourceItemId, content }) =>
      templateSourceItemId !== undefined ||
      !("document" in content) ||
      uploadsEveryFile(content),
    { path: ["content"], message: draftFileMessage }
  )
  .refine(
    ({ templateSourceItemId, inheritedLinkIndexes, content }) => {
      if (inheritedLinkIndexes === undefined) {
        return true;
      }
      if (templateSourceItemId === undefined || !("document" in content)) {
        return false;
      }
      const links = content.document.doc.content.flatMap(explicitLinks);
      return inheritedLinkIndexes.every((index) => index < links.length);
    },
    {
      path: ["inheritedLinkIndexes"],
      message: "Inherited links must be links in a template's Content.",
    }
  );
