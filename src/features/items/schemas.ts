import { z } from "zod";

import {
  captureFileCountLimit,
  captureFile,
  captureTotalFileSizeLimit,
  relativePath,
} from "@/features/assets/schemas";
import { membershipReference } from "@/features/collections/schemas";
import { inputText, nameLengthLimit } from "@/lib/input-text";

import { contentDocumentShape, webUrl } from "./content/schema";
import { assetReferences, originalText } from "./content/serialization";
import { templateTarget } from "./content/templates";

// Shared Content contract for other layers (database schema and migration).
export { contentDocumentShape, webUrl } from "./content/schema";
export type { ContentDocument } from "./content/schema";

export const itemTypes = [
  "Reference",
  "Recipe",
  "Reusable Part",
  "Principle",
  "Note",
] as const;
export const stances = [
  "unspecified",
  "inspiration",
  "preference",
  "rule",
  "alternative",
  "avoid",
] as const;
export const stanceLabels = {
  unspecified: "Unspecified",
  inspiration: "Inspiration",
  preference: "Preference",
  rule: "Rule",
  alternative: "Alternative",
  avoid: "Avoid",
} as const satisfies Record<(typeof stances)[number], string>;
export const validities = [
  "unspecified",
  "verified",
  "needs-reverification",
  "deprecated",
] as const;
export const validityLabels = {
  unspecified: "Unspecified",
  verified: "Verified",
  "needs-reverification": "Needs reverification",
  deprecated: "Deprecated",
} as const satisfies Record<(typeof validities)[number], string>;

export const verificationEvidence = z.strictObject({
  scope: inputText.trim().min(1, "Enter the verification scope.").max(10_000),
  version: inputText.trim().max(10_000),
  conditions: inputText.trim().max(10_000),
  date: z.iso.date(),
  notes: inputText.trim().max(1_000_000),
});
export type VerificationEvidence = z.infer<typeof verificationEvidence>;

const validityTarget = {
  id: z.uuid(),
  revision: z.number().int().nonnegative(),
};
export const setValidityInput = z.union([
  z.strictObject({
    ...validityTarget,
    validity: z.literal("verified"),
    evidence: verificationEvidence.extend({
      date: verificationEvidence.shape.date.refine(
        (date) =>
          date <=
          new Date(Date.now() + 14 * 60 * 60 * 1000).toISOString().slice(0, 10),
        "Enter a verification date that is today or earlier."
      ),
    }),
  }),
  z.strictObject({
    ...validityTarget,
    validity: z.enum(["unspecified", "needs-reverification", "deprecated"]),
  }),
]);
const copiedText = inputText
  .max(1_000_000)
  .refine((value) => value.trim().length > 0, "Enter content.");
export const textContent = z.object({
  kind: z.literal("text"),
  text: copiedText,
});
export const codeContent = textContent.extend({
  kind: z.literal("code"),
  language: inputText.max(100).optional(),
  filename: inputText.max(1024).optional(),
  usage: inputText.max(10_000).optional(),
});
export const linkContent = z.object({ kind: z.literal("link"), url: webUrl });
export const captureContentLimit = 20;
export const contentLimitMessage = `Add at most ${captureContentLimit} Content entries.`;
const fileContent = z.object({
  kind: z.enum(["image", "file"]),
  file: captureFile,
  relativePath: relativePath.optional(),
});

const captureContent = z.discriminatedUnion("kind", [
  textContent,
  codeContent,
  linkContent,
  fileContent,
]);

const sourceFields = z.object({
  url: webUrl.optional(),
  project: inputText.trim().min(1).max(2000).optional(),
  commit: inputText.trim().min(1).max(2000).optional(),
  document: inputText.trim().min(1).max(2000).optional(),
});
export const sourceInput = sourceFields.refine(
  (source) => Object.values(source).some((value) => value !== undefined),
  "Enter Source information."
);
export const captureContentArray = z
  .array(captureContent)
  .min(1, "Add at least one Content entry.")
  .max(captureContentLimit, contentLimitMessage)
  .refine(
    (entries) =>
      entries.reduce(
        (total, entry) => total + ("file" in entry ? entry.file.size : 0),
        0
      ) <= captureTotalFileSizeLimit,
    "The combined file size must be at most 100 MiB."
  );
export const draftFileMessage =
  "Every draft file must correspond to a Content attachment.";
// A document created from a template keeps all of its blocks and can reference
// the template's files, so only its new files are limited.
export const templateDocumentCapture = z
  .strictObject({
    document: contentDocumentShape,
    files: z
      .array(
        z.strictObject({
          assetId: z.uuid(),
          file: captureFile,
        })
      )
      .max(captureFileCountLimit),
  })
  .refine(
    ({ files }) =>
      files.reduce((total, entry) => total + entry.file.size, 0) <=
      captureTotalFileSizeLimit,
    "The combined file size must be at most 100 MiB."
  )
  .refine(({ document, files }) => {
    const ids = new Set(files.map(({ assetId }) => assetId));
    const referenced = new Set(
      assetReferences(document).map(({ assetId }) => assetId)
    );
    return (
      ids.size === files.length && [...ids].every((id) => referenced.has(id))
    );
  }, draftFileMessage)
  .refine(
    ({ document }) =>
      document.doc.content.some((node) => originalText(node).trim().length > 0),
    "Enter content."
  );
export const withinContentLimit = ({
  document,
}: z.output<typeof templateDocumentCapture>) =>
  document.doc.content.filter(
    (node) =>
      node.type === "horizontalRule" || originalText(node).trim().length > 0
  ).length <= captureContentLimit;
export const uploadsEveryFile = ({
  document,
  files,
}: z.output<typeof templateDocumentCapture>) => {
  const ids = new Set(files.map(({ assetId }) => assetId));
  return assetReferences(document).every(({ assetId }) => ids.has(assetId));
};
const documentCapture = templateDocumentCapture
  .refine(uploadsEveryFile, draftFileMessage)
  .refine(withinContentLimit, contentLimitMessage);
export type DocumentCapture = z.infer<typeof documentCapture>;
// Tags typed into one comma-separated field.
export const splitTags = (value: string) =>
  value
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);

export const tagList = (tag: z.ZodType<string, string>) =>
  z
    .array(tag)
    .max(50, "Add at most 50 Tags.")
    .transform((tags) => [...new Set(tags.filter((value) => value !== ""))]);
export const captureTag = inputText
  .trim()
  .max(100, "Each Tag must be at most 100 characters.");
// What a comma-separated Tags field accepts.
export const typedTags = z
  .string()
  .transform(splitTags)
  .pipe(tagList(captureTag));
export const titleMessage = "Enter a title.";
export const captureInput = z.object({
  id: z.uuid().optional(),
  derivedFromItemId: z.uuid().optional(),
  allowDuplicate: z.boolean().optional(),
  title: inputText.trim().min(1, titleMessage).max(nameLengthLimit),
  content: z.union([documentCapture, captureContent, captureContentArray]),
  sources: z.array(sourceInput).max(20, "Add at most 20 Sources.").optional(),
  notes: inputText.max(1_000_000).optional(),
  collectionIds: z
    .array(z.uuid())
    .refine((ids) => new Set(ids).size === ids.length),
  itemType: z.enum(itemTypes).optional(),
  stance: z.enum(stances).optional(),
  tags: tagList(captureTag).optional(),
});
export type CaptureInput = z.input<typeof captureInput>;
export const relationshipTypes = [
  "related to",
  "derived from",
  "implements",
  "alternative to",
  "supersedes",
] as const;

// A 0–1 image ratio as a percentage, without floating point noise.
export const formatPercent = (value: number) =>
  String(Number((value * 100).toPrecision(15)));

export const relationshipInput = z.object({
  sourceItemId: z.uuid(),
  targetItemId: z.uuid(),
  type: z.enum(relationshipTypes),
});
export type RelationshipInput = z.infer<typeof relationshipInput>;

export const relationshipLabel = (
  itemId: string,
  relationship: Pick<RelationshipInput, "sourceItemId" | "type">
) => {
  const outgoing = relationship.sourceItemId === itemId;
  const { type } = relationship;
  const text = outgoing
    ? type
    : {
        "related to": "related to",
        "derived from": "source of",
        implements: "implemented by",
        "alternative to": "alternative to",
        supersedes: "superseded by",
      }[type];
  return text.charAt(0).toUpperCase() + text.slice(1);
};

// False when the Relationship was already gone.
export const relationshipRemoval = z.object({ removed: z.boolean() });

export const linkMetadata = z.object({
  title: z.string().optional(),
  description: z.string().optional(),
  site: z.string().optional(),
  image: z.string().optional(),
  favicon: z.string().optional(),
});
export type LinkMetadata = z.infer<typeof linkMetadata>;
export const linkPreviewInput = z.object({ url: webUrl });
const storedContent = z.union([
  textContent,
  codeContent,
  linkContent,
  z.object({
    kind: z.enum(["image", "file"]),
    assetId: z.uuid(),
    filename: z.string(),
    relativePath: relativePath.optional(),
    mediaType: z.string(),
    size: z.number().nonnegative(),
    alt: z.string().max(1024).optional(),
  }),
]);
export type StoredContent = z.infer<typeof storedContent>;

// Origin (GLOSSARY): the user, one named Agent connection or one named AI service.
const origin = z.union([
  z.literal("user"),
  z.templateLiteral(["agent:", z.string().min(1)]),
  z.templateLiteral(["ai:", z.string().min(1)]),
]);
export type Origin = z.infer<typeof origin>;
export const formatOrigin = (value: Origin) => {
  if (value === "user") {
    return "User";
  }
  const name = value.slice(value.indexOf(":") + 1);
  return `${name} (${value.startsWith("agent:") ? "Agent" : "AI service"})`;
};

// "You" for Items you saved, else the connection or service that saved them.
export const originName = (value: Origin) =>
  value === "user" ? "You" : value.slice(value.indexOf(":") + 1);

const itemLifecycle = z.enum(["active", "archived", "trashed"]);
const relationshipReference = relationshipInput.extend({
  origin,
  createdByConnectionId: z.string().optional(),
  otherItem: z.object({
    id: z.uuid(),
    title: z.string(),
    itemType: z.enum(itemTypes).nullable(),
    lifecycle: itemLifecycle,
    // First Membership path of the related Item, for its location column.
    location: z.string().optional(),
  }),
});

// An Item that supersedes another one, read from the incoming Relationship
// Origin identifies who added the supersedes Relationship.
const itemSuccessor = z.object({
  id: z.uuid(),
  title: z.string(),
  scope: z.string().nullable(),
  lifecycle: itemLifecycle.exclude(["trashed"]),
  validity: z.enum(validities),
  origin,
});
export type ItemSuccessor = z.infer<typeof itemSuccessor>;
// Successors named in each summary; the count covers all of them.
export const listedSuccessors = 3;
export const itemSuccessorSummary = z.object({
  supersededBy: itemSuccessor.array().max(listedSuccessors),
  supersededByCount: z.int().nonnegative(),
});
export type ItemSuccessorSummary = z.infer<typeof itemSuccessorSummary>;
// Agents get the start of a long scope; read_item on the successor has it all.
export const agentScopeLength = 200;
export const agentItemSuccessor = itemSuccessor.extend({
  scope: z.string().max(agentScopeLength).nullable(),
});
export const agentSuccessorSummary = itemSuccessorSummary.extend({
  supersededBy: agentItemSuccessor.array().max(listedSuccessors),
});

export const capturedItem = z.object({
  id: z.uuid(),
  title: z.string(),
  content: contentDocumentShape,
  sources: z.array(
    sourceFields.extend({ url: webUrl.nullable(), metadata: linkMetadata })
  ),
  notes: z.string(),
  collectionIds: z.array(z.uuid()),
  itemType: z.enum(itemTypes).nullable(),
  stance: z.enum(stances),
  tags: z.array(z.string()),
  lifecycle: itemLifecycle,
  maturity: z.enum(["raw", "reviewed"]),
  validity: z.enum(validities),
  origin: z.literal("user"),
  replayed: z.literal(true).optional(),
});

export type CapturedItem = z.infer<typeof capturedItem>;

const imageFraction = z.number().min(0).max(1);
export const imageRegion = z
  .strictObject({
    x: imageFraction,
    y: imageFraction,
    width: imageFraction.positive(),
    height: imageFraction.positive(),
  })
  .refine(
    ({ x, y, width, height }) => x + width <= 1 && y + height <= 1,
    "Select a rectangle inside the image."
  );
export type ImageRegion = z.infer<typeof imageRegion>;

export const regionCommentTextLimit = 4000;
export const regionCommentText = z
  .string()
  .trim()
  .min(1, "Enter a comment.")
  .max(regionCommentTextLimit)
  .refine((text) => !text.includes("\0"), "Enter valid comment text.");
export const regionComment = z.object({
  id: z.uuid(),
  assetId: z.uuid(),
  region: imageRegion,
  text: regionCommentText,
});
export type RegionComment = z.infer<typeof regionComment>;
// The Revision that added a comment keeps its place among the others.
export const deletedRegionComment = regionComment.extend({
  createdRevision: z.int().nonnegative(),
});

const recordedVerification = verificationEvidence
  .extend({
    origin,
    revision: z.number().int().nonnegative(),
  })
  .strip();

// Detail exposes the versioned canonical Content document.
export const itemDetail = capturedItem
  .pick({
    id: true,
    title: true,
    itemType: true,
    sources: true,
    notes: true,
    lifecycle: true,
    maturity: true,
    validity: true,
    stance: true,
  })
  .extend({
    content: contentDocumentShape,
    // Stored pixel dimensions, before EXIF orientation, for the web views.
    imageSizes: z
      .record(z.uuid(), z.object({ width: z.number(), height: z.number() }))
      .optional(),
    regionComments: regionComment.array(),
    templates: templateTarget.array().optional(),
    skill: z
      .object({
        entryAssetId: z.uuid(),
        entryPath: z.string(),
        usage: z.string().optional(),
        version: z.string().optional(),
      })
      .optional(),
    origin,
    createdByConnectionId: z.string().nullable(),
    agentEditLocked: z.boolean().optional(),
    description: z.string().nullable(),
    usage: z.string().nullable(),
    compatibility: z.string().nullable(),
    revision: z.number().int().nonnegative(),
    tags: z.array(z.string()),
    agentContributions: z
      .object({
        connectionId: z.string(),
        origin,
        contentBlocks: z.array(z.int().nonnegative()),
        tags: z.array(z.string()),
        // Whether the current title and summary are still the Agent's.
        title: z.boolean().optional(),
        summary: z.boolean().optional(),
      })
      .optional(),
    // The latest Agent revision: when it happened and the files it added.
    agentRevision: z
      .object({ at: z.iso.datetime(), files: z.array(z.string()) })
      .nullable()
      .optional(),
    scope: z.string().nullable(),
    agentDescription: z.string().nullable(),
    agentDescriptionOrigin: origin.nullable(),
    agentObservation: z.string().nullable(),
    agentObservationOrigin: origin.nullable(),
    verification: recordedVerification.nullable(),
    verificationHistory: z.array(
      recordedVerification.extend({ retiredAt: z.iso.datetime() })
    ),
    memberships: z.array(membershipReference),
    relationships: z.array(relationshipReference),
    supersededBy: z.array(itemSuccessor),
    // When the owner marked the Item Reviewed; null when Raw or unrecorded.
    reviewedAt: z.iso.datetime().nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  });
export type ItemDetail = z.infer<typeof itemDetail>;

// Only agent connections (not AI services) may revise their own Items.
export const agentCanRevise = (
  detail: Pick<
    ItemDetail,
    | "createdByConnectionId"
    | "agentEditLocked"
    | "maturity"
    | "lifecycle"
    | "origin"
  >
) =>
  detail.createdByConnectionId !== null &&
  detail.origin !== "user" &&
  detail.agentEditLocked !== true &&
  detail.maturity === "raw" &&
  detail.lifecycle === "active";

const previousLifecycle = z.enum(["active", "archived"]);
export type PreviousLifecycle = z.infer<typeof previousLifecycle>;
export const previousLifecycleLabels = {
  active: "Active",
  archived: "Archived",
} as const satisfies Record<PreviousLifecycle, string>;
// Lightweight Item identity and display metadata for discovery.
export const itemSummary = itemDetail.pick({
  id: true,
  title: true,
  itemType: true,
  description: true,
  createdAt: true,
});

const browseItemSummary = itemSummary.extend({
  validity: itemDetail.shape.validity,
  previewAssetId: z.uuid().nullable(),
});
export type BrowseItemSummary = z.infer<typeof browseItemSummary>;
// One opening line of an Item's Content, as a small card draws it.
const previewLine = z.object({
  type: z.enum(["heading", "paragraph", "quote", "step"]),
  text: z.string(),
  done: z.boolean(),
});
export type PreviewLine = z.infer<typeof previewLine>;

export const galleryItemPreview = z.object({
  id: z.uuid(),
  excerpt: z.string(),
  opening: previewLine.array(),
  code: z.string().nullable(),
  filename: z.string().nullable(),
  language: z.string().nullable(),
  heading: z.string().nullable(),
  files: z.string().array(),
  relatedCount: z.int().nonnegative(),
  relatedPreviewIds: z.uuid().array(),
  url: z.string().nullable(),
});
export type GalleryItemPreview = z.infer<typeof galleryItemPreview>;

export const trashedItemDetail = itemDetail.extend({
  lifecycle: z.literal("trashed"),
  previousLifecycle,
  previewAssetId: z.uuid().nullable(),
  preview: galleryItemPreview.optional(),
  removedMemberships: membershipReference.array(),
  keptFiles: z.array(
    z.object({
      assetId: z.uuid(),
      filename: z.string(),
      mediaType: z.string().nullable(),
      previewAssetId: z.uuid().nullable(),
      usedBy: z.array(
        z.object({
          id: z.uuid(),
          title: z.string(),
          itemType: z.enum(itemTypes).nullable(),
          description: z.string().nullable(),
        })
      ),
    })
  ),
});

export const browseItemPage = z.object({
  items: browseItemSummary.array(),
  hasNext: z.boolean(),
});

// Browse pages share one size so clients can place an Item in the full order.
export const itemPageSize = 24;
export const itemPageInput = z.object({
  page: z.int().min(0).max(1_000_000).default(0),
});
export const itemOrder = z.enum(["newest", "oldest"]);
export type ItemOrder = z.infer<typeof itemOrder>;
// All Items shows current Items by type; Deprecated Items are listed apart.
export const allItemsFilter = z.enum([...itemTypes, "deprecated"]);
export type AllItemsFilter = z.infer<typeof allItemsFilter>;
export const allItemsQuery = z.string().trim().normalize().min(1).max(300);
export const allItemsInput = itemPageInput.extend({
  type: allItemsFilter.optional(),
  order: itemOrder.default("newest"),
  // Matches titles and descriptions, like the All Items search field says.
  query: allItemsQuery.optional(),
});
const allItemSummary = browseItemSummary.extend({
  memberships: membershipReference.array(),
});
const count = z.int().nonnegative();
const allItemCounts = z.object({
  // Every Active Item that matches the query, Deprecated included.
  total: count,
  // Active Items that are not Deprecated, the "All" filter.
  current: count,
  deprecated: count,
  types: z.record(z.enum(itemTypes), count),
});
export type AllItemCounts = z.infer<typeof allItemCounts>;
export const allItemPage = browseItemPage.extend({
  items: allItemSummary.array(),
  gallery: galleryItemPreview.array(),
  counts: allItemCounts,
  // Matching Items per date group: "today", "yesterday" or a UTC month such
  // as "2026-12", which leaves out the two days counted apart.
  dates: z.record(z.string(), count),
});
export type AllItemSummary = z.infer<typeof allItemSummary>;

// Inbox rows carry their Origin and the card preview of their Content.
export const inboxItem = browseItemSummary.extend({
  origin,
  preview: galleryItemPreview,
});
export type InboxItem = z.infer<typeof inboxItem>;

// Unreviewed agent items carry the Inbox row and preview, the revision the
// review writes against, and every Collection the Item belongs to.
export const unreviewedItem = inboxItem.extend({
  revision: itemDetail.shape.revision,
  memberships: membershipReference.array(),
});
export type UnreviewedItem = z.infer<typeof unreviewedItem>;

// The Inbox and Unreviewed agent items filter by the name that saved an Item.
export const workbenchFilter = z.object({
  origin: inputText.min(1).optional(),
});
// Items leave these lists while they are worked through, so a page starts after
// the last loaded Item instead of at an offset. Its creation time keeps the
// microseconds that dates lose, and the place survives the Item's deletion.
const workbenchPosition = z.object({
  id: z.uuid(),
  createdAt: z.iso.datetime({ precision: 6 }),
});
export type WorkbenchPosition = z.infer<typeof workbenchPosition>;
export const workbenchInput = z.object({
  after: workbenchPosition.optional(),
  ...workbenchFilter.shape,
  order: itemOrder.default("oldest"),
});
export type WorkbenchInput = z.infer<typeof workbenchInput>;
export type WorkbenchFilter = Partial<Omit<WorkbenchInput, "after">>;
// Counts cover the whole list, whatever the filter or page.
const workbenchCounts = z.object({
  total: count,
  origins: z.object({ name: z.string(), count }).array(),
});
export type WorkbenchCounts = z.infer<typeof workbenchCounts>;
export const inboxPage = z.object({
  items: inboxItem.array(),
  // Where the next page starts, or null at the end of the list.
  next: workbenchPosition.nullable(),
  counts: workbenchCounts,
});
export const unreviewedPage = inboxPage.extend({
  items: unreviewedItem.array(),
});
export type InboxPage = z.infer<typeof inboxPage>;
export type UnreviewedPage = z.infer<typeof unreviewedPage>;
export const archivedPage = z.object({
  items: itemSummary.array(),
  hasNext: z.boolean(),
  total: count,
});
const trashedItemSummary = itemSummary.extend({
  previousLifecycle,
  movedAt: z.iso.datetime().nullable(),
  previewAssetId: z.uuid().nullable(),
  memberships: membershipReference.array(),
  preview: galleryItemPreview.optional(),
});
export type TrashedItemSummary = z.infer<typeof trashedItemSummary>;
export const trashedInput = itemPageInput.extend({
  was: previousLifecycle.optional(),
});
const trashGroupCounts = z.object({
  today: count,
  week: count,
  earlier: count,
});
export type TrashGroupCounts = z.infer<typeof trashGroupCounts>;
// Counts cover all of Trash, whatever the filter or page.
const trashCounts = z.object({
  active: trashGroupCounts,
  archived: trashGroupCounts,
});
export type TrashCounts = z.infer<typeof trashCounts>;
export const trashedPage = z.object({
  items: trashedItemSummary.array(),
  hasNext: z.boolean(),
  counts: trashCounts,
});
export type TrashedItemDetail = z.infer<typeof trashedItemDetail>;
export type MovedItemNotice = Pick<
  ItemDetail,
  "id" | "title" | "createdAt" | "itemType" | "validity"
>;

// A pinned Item is a top-bar destination; `path` is its first Membership, the
// Space that colours its pin, or null while the Item sits in Inbox.
export const pinnedItem = itemDetail
  .pick({ id: true, title: true, itemType: true })
  .extend({ path: z.string().nullable() });
export type PinnedItem = z.infer<typeof pinnedItem>;
// The top bar keeps only the ids of this session's open pages.
export const openItemsBatchSize = 200;
export const openItemsInput = z.object({
  ids: z.uuid().array().max(openItemsBatchSize),
});
export const setItemPinnedInput = z.object({
  id: z.uuid(),
  pinned: z.boolean(),
});

// Relationship selection needs location context without expanding general discovery.
// Add Relationship lists each target with its card preview (Paper 06.2).
const relationshipTarget = itemSummary.extend({
  memberships: z.array(membershipReference),
  previewAssetId: z.uuid().nullable(),
  preview: galleryItemPreview.nullable(),
});
export type RelationshipTarget = z.infer<typeof relationshipTarget>;
export const relationshipQueryLimit = 300;
export const relationshipTargetsInput = itemPageInput.extend({
  sourceItemId: z.uuid(),
  query: inputText.trim().max(relationshipQueryLimit).default(""),
  itemType: z.enum(itemTypes).optional(),
});
export const relationshipTargetPage = z.object({
  items: relationshipTarget.array(),
  hasNext: z.boolean(),
  total: count,
});

// Update accepts only explicitly targeted Item fields. Content uses the same
// document and file shape as capture, but existing private asset references
// do not need to be uploaded again.
export const editDocument = z
  .strictObject({
    document: contentDocumentShape,
    files: z
      .array(
        z.strictObject({
          assetId: z.uuid(),
          file: captureFile,
        })
      )
      .max(captureFileCountLimit),
  })
  .refine(
    ({ document }) =>
      document.doc.content.some((node) => originalText(node).trim().length > 0),
    "Content can’t be empty."
  )
  .refine(({ document, files }) => {
    const refs = new Set(
      assetReferences(document).map(({ assetId }) => assetId)
    );
    return (
      files.length === new Set(files.map(({ assetId }) => assetId)).size &&
      files.every(({ assetId }) => refs.has(assetId)) &&
      files.reduce((total, { file }) => total + file.size, 0) <=
        captureTotalFileSizeLimit
    );
  }, "Invalid Content or attachments.");

const storedSourceLimit = 1000;
export const updateItemInput = captureInput
  .pick({
    title: true,
    itemType: true,
    stance: true,
    sources: true,
    notes: true,
    tags: true,
  })
  .extend({
    itemType: z.enum(itemTypes).nullable(),
    // Links added to Content become Sources, so a stored list can be longer
    // than what one capture accepts.
    sources: z
      .array(sourceInput)
      .max(storedSourceLimit, `Keep at most ${storedSourceLimit} Sources.`)
      .optional(),
    maturity: capturedItem.shape.maturity,
    description: inputText.max(1_000_000).nullable(),
    usage: inputText.max(1_000_000).nullable(),
    scope: inputText.max(1_000_000).nullable(),
    compatibility: inputText.max(1_000_000).nullable(),
    content: editDocument,
    preserveVerification: z.boolean(),
    // Retired evidence, by the Revision it verified, to make current again.
    reinstateVerificationRevision: z.number().int().nonnegative(),
  })
  .partial()
  .extend({
    id: z.uuid(),
    revision: z.number().int().nonnegative(),
  })
  .strict();
export type UpdateItemInput = z.input<typeof updateItemInput>;
export const updatedItem = z.object({
  revision: z.number().int().nonnegative(),
  validity: z.enum(validities),
  replacements: z.array(z.object({ draftId: z.uuid(), assetId: z.uuid() })),
  // Links in the saved Content that became Sources with this edit.
  linkedSources: z.string().array(),
  content: contentDocumentShape.optional(),
});

// Bounded so one all-or-nothing batch stays reasonable.
const itemBatchLimit = 5000;
export const itemTagLimit = 50;
export const itemBatchInput = z.object({
  ids: z
    .array(z.uuid())
    .min(1)
    .max(itemBatchLimit)
    .refine((ids) => new Set(ids).size === ids.length, "Items must be unique."),
});
export const itemBatchResult = z.object({ ids: z.uuid().array() });
export const addTagsInput = itemBatchInput.extend({
  tags: tagList(captureTag).pipe(z.array(z.string()).min(1, "Enter a Tag.")),
});
// Only the Tags each Item did not have before, so Undo leaves the others.
export const addedTags = z.object({
  added: z
    .array(z.object({ id: z.uuid(), tags: z.string().array() }))
    .max(itemBatchLimit),
});
