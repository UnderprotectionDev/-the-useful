import { z } from "zod";

// Search params of `GET /api/collections/<id>/package`. Archived Items are
// included only with `?archived=true`.
export const collectionPackageParams = z.object({
  archived: z.literal("true").optional(),
});

export const collectionPackagePath = (
  collectionId: string,
  { includeArchived }: { includeArchived: boolean }
) => {
  const params: z.input<typeof collectionPackageParams> = includeArchived
    ? { archived: "true" }
    : {};
  const query = new URLSearchParams(params).toString();
  return `/api/collections/${collectionId}/package${query === "" ? "" : `?${query}`}`;
};
