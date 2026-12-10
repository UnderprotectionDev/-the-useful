import "@tanstack/react-start/server-only";
import { collections } from "@/features/collections/procedures.server";
import { status } from "@/features/foundation/public.server";
import { items } from "@/features/items/public.server";
import { library } from "@/features/library/public.server";
import { search } from "@/features/search/procedures.server";

export const rpcRouter = {
  foundation: { status },
  library: { open: library },
  collections,
  items,
  search,
};
