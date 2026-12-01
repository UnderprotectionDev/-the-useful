import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/db/client.server";
import { item } from "@/db/schema/items";
import { serverEnv } from "@/env.server";

if (Bun.env.PRIVATE_ACCESS_TEST_DATABASE !== "1") {
  throw new Error("An isolated test database is required");
}
const db = getDatabase();
const ownerId = serverEnv.OWNER_ID;
if (!db || ownerId === undefined) {
  throw new Error("Configure isolated test services");
}
const id = z.uuid().parse(Bun.argv[2]);
// The creation/editing of this metadata is covered by later product phases.
await db
  .update(item)
  .set({
    description: "A stored description",
    origin: "agent:Codex",
    agentDescription: "A separate Agent explanation",
    agentDescriptionOrigin: "agent:Codex",
    usage: "Example for a keyboard-operated navigation",
    scope: "Desktop web",
    createdAt: new Date("2026-11-26T12:00:00Z"),
    updatedAt: new Date("2026-11-27T13:01:00Z"),
  })
  .where(and(eq(item.id, id), eq(item.ownerId, ownerId)));
