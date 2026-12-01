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
const webUrl = z.url({ protocol: /^https?$/u });
const copiedText = z
  .string()
  .max(1_000_000)
  .refine((value) => value.trim().length > 0, "Enter content.");
const textContent = z.object({
  kind: z.enum(["text", "code"]),
  text: copiedText,
});
const linkContent = z.object({ kind: z.literal("link"), url: webUrl });
const fileContent = z.object({
  kind: z.enum(["image", "file"]),
  file: z.file().max(25 * 1024 * 1024),
});

export const captureInput = z.object({
  allowDuplicate: z.boolean().optional(),
  title: z.string().trim().min(1).max(300),
  content: z.union([textContent, linkContent, fileContent]),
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
  linkContent,
  z.object({
    kind: z.enum(["image", "file"]),
    assetId: z.uuid(),
    filename: z.string(),
    mediaType: z.string(),
    size: z.number().nonnegative(),
  }),
]);
export type StoredContent = z.infer<typeof storedContent>;

export const capturedItem = z.object({
  id: z.uuid(),
  title: z.string(),
  content: z.array(storedContent),
  sources: z.array(z.object({ url: webUrl, metadata: linkMetadata })),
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
