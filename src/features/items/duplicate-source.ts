import { z } from "zod";

export const duplicateSourceData = z.object({
  matches: z
    .array(
      z.object({
        id: z.uuid(),
        title: z.string(),
        lifecycle: z.enum(["active", "archived"]),
        collectionPaths: z.array(z.string()),
        sourceUrls: z.array(z.string()),
      })
    )
    .min(1),
});

export type DuplicateSourceMatch = z.infer<
  typeof duplicateSourceData
>["matches"][number];
