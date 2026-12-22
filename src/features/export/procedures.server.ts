import { z } from "zod";

import { collectionId } from "@/features/collections/schemas";
import { ownerProcedure } from "@/server/access/owner-procedure.server";

import { librarySummary, packageContents } from "./schemas";
import {
  readLibrarySummary,
  readPackageContents,
} from "./server/export-summary.server";

export const exports = {
  librarySummary: ownerProcedure
    .output(librarySummary)
    .handler(async ({ context }) => await readLibrarySummary(context.owner.id)),
  packageContents: ownerProcedure
    .input(z.object({ id: collectionId }))
    .output(packageContents)
    .handler(
      async ({ context, input }) =>
        await readPackageContents(context.owner.id, input.id)
    ),
};
