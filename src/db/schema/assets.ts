import { pgTable, text, uuid } from "drizzle-orm/pg-core";

import { user } from "./auth";

export const asset = pgTable("asset", {
  id: uuid().primaryKey(),
  ownerId: text("owner_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  filename: text().notNull(),
});
