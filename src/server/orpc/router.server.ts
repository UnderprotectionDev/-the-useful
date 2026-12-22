import "@tanstack/react-start/server-only";
import { agentAccess } from "@/features/agent-access/procedures.server";
import { collections } from "@/features/collections/procedures.server";
import { exports } from "@/features/export/procedures.server";
import { status } from "@/features/foundation/public.server";
import { items } from "@/features/items/public.server";
import { library, libraryHome } from "@/features/library/public.server";
import { search } from "@/features/search/procedures.server";

export const rpcRouter = {
  foundation: { status },
  library: { open: library, home: libraryHome },
  agentAccess,
  collections,
  exports,
  items,
  search,
};
