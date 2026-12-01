import { z } from "zod";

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
const webUrl = z.url({
  protocol: /^https?$/u,
  error: "Enter an HTTP or HTTPS URL.",
});
const copiedText = z
  .string()
  .max(1_000_000)
  .refine((value) => value.trim().length > 0, "Enter content.");
const textContent = z.object({
  kind: z.literal("text"),
  text: copiedText,
});
const codeContent = textContent.extend({
  kind: z.literal("code"),
  language: z.string().max(100).optional(),
  filename: z.string().max(1024).optional(),
  usage: z.string().max(10_000).optional(),
});
const relativePath = z
  .string()
  .max(4096)
  .refine(
    (value) =>
      !value.includes("\\") &&
      !value.includes(":") &&
      !value.includes("\0") &&
      value
        .split("/")
        .every(
          (segment) => segment !== "" && segment !== "." && segment !== ".."
        ),
    "Enter a relative file path."
  );
const linkContent = z.object({ kind: z.literal("link"), url: webUrl });
export const captureFileSizeLimit = 25 * 1024 * 1024;
const captureTotalFileSizeLimit = 100 * 1024 * 1024;
export const captureContentLimit = 20;
const fileContent = z.object({
  kind: z.enum(["image", "file"]),
  file: z.file().max(captureFileSizeLimit, "Each file must be at most 25 MiB."),
  relativePath: relativePath.optional(),
});

const captureContent = z.discriminatedUnion("kind", [
  textContent,
  codeContent,
  linkContent,
  fileContent,
]);
export type CaptureContent = z.input<typeof captureContent>;

const sourceFields = z.object({
  url: webUrl.optional(),
  project: z.string().trim().min(1).max(2000).optional(),
  commit: z.string().trim().min(1).max(2000).optional(),
  document: z.string().trim().min(1).max(2000).optional(),
});
const sourceInput = sourceFields.refine(
  (source) => Object.values(source).some((value) => value !== undefined),
  "Enter Source information."
);
export const captureContentArray = z
  .array(captureContent)
  .min(1, "Add at least one Content entry.")
  .max(captureContentLimit, "Add at most 20 Content entries.")
  .refine(
    (entries) =>
      entries.reduce(
        (total, entry) => total + ("file" in entry ? entry.file.size : 0),
        0
      ) <= captureTotalFileSizeLimit,
    "The combined file size must be at most 100 MiB."
  );
export const captureInput = z.object({
  allowDuplicate: z.boolean().optional(),
  title: z.string().trim().min(1, "Enter a title.").max(300),
  content: z.union([captureContent, captureContentArray]),
  sources: z.array(sourceInput).max(20, "Add at most 20 Sources.").optional(),
  notes: z.string().max(1_000_000).optional(),
  collectionIds: z
    .array(z.uuid())
    .refine((ids) => new Set(ids).size === ids.length),
  itemType: z.enum(itemTypes).optional(),
  stance: z.enum(stances).optional(),
  tags: z
    .array(z.string().trim().max(100))
    .max(50)
    .transform((tags) => [...new Set(tags.filter((tag) => tag !== ""))])
    .optional(),
});
export type CaptureInput = z.input<typeof captureInput>;
const linkMetadata = z.object({
  title: z.string().optional(),
  description: z.string().optional(),
  site: z.string().optional(),
  image: z.string().optional(),
  favicon: z.string().optional(),
});
export type LinkMetadata = z.infer<typeof linkMetadata>;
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

export const capturedItem = z.object({
  id: z.uuid(),
  title: z.string(),
  content: z.array(storedContent),
  sources: z.array(
    sourceFields.extend({ url: webUrl.nullable(), metadata: linkMetadata })
  ),
  notes: z.string(),
  collectionIds: z.array(z.uuid()),
  itemType: z.enum(itemTypes).nullable(),
  stance: z.enum(stances),
  tags: z.array(z.string()),
  lifecycle: z.enum(["active", "archived", "trashed"]),
  maturity: z.enum(["raw", "reviewed"]),
  validity: z.enum([
    "unspecified",
    "verified",
    "needs-reverification",
    "deprecated",
  ]),
  origin: z.literal("user"),
});

export type CapturedItem = z.infer<typeof capturedItem>;

// The owner detail read keeps the original ordered Content representation.
export const itemDetail = capturedItem
  .pick({
    id: true,
    title: true,
    itemType: true,
    content: true,
    sources: true,
    notes: true,
  })
  .extend({
    origin,
    description: z.string().nullable(),
    usage: z.string().nullable(),
    scope: z.string().nullable(),
    agentDescription: z.string().nullable(),
    agentDescriptionOrigin: origin.nullable(),
    membershipPaths: z.array(z.string()),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  });
export type ItemDetail = z.infer<typeof itemDetail>;
