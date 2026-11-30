import "@tanstack/react-start/server-only";
import { status } from "@/features/foundation/public.server";
import { library } from "@/features/library/public.server";

export const rpcRouter = { foundation: { status }, library: { open: library } };
