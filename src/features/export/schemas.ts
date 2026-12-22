import { z } from "zod";

import { membershipInput } from "@/features/collections/schemas";
import { browseItemPage, galleryItemPreview } from "@/features/items/schemas";

const count = z.int().nonnegative();

// What the Library export ZIP will hold. Every Lifecycle is included, so a
// Space counts the Archived and Trashed Items filed in it.
export const librarySummary = z.object({
  items: z.object({ active: count, archived: count, trashed: count }),
  spaces: z.object({ id: z.uuid(), name: z.string(), items: count }).array(),
  // Collections inside Spaces; Spaces are listed on their own.
  collections: count,
  originalFiles: count,
});
export type LibrarySummary = z.infer<typeof librarySummary>;

const packageItem = browseItemPage.shape.items.element
  .pick({
    id: true,
    title: true,
    itemType: true,
    description: true,
    previewAssetId: true,
  })
  .extend({
    // Items in Trash are never packaged.
    lifecycle: z.enum(["active", "archived"]),
    preview: galleryItemPreview,
  });
export type PackageItem = z.infer<typeof packageItem>;

// Every Item a Collection package can hold, in folder order, and the folders
// it is filed in.
export const packageContents = z.object({
  items: packageItem.array(),
  memberships: membershipInput.array(),
  // The Collection and everything below it, oldest first.
  folderIds: z.uuid().array(),
});
export type PackageContents = z.infer<typeof packageContents>;
