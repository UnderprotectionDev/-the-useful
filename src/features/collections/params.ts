import { z } from "zod";

import { collectionId } from "@/features/collections/schemas";

export const collectionParams = z.object({ collectionId });
