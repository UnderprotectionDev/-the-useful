import { customType } from "drizzle-orm/pg-core";

// Bun.SQL natively encodes objects as JSONB. Drizzle's generic jsonb mapper
// stringifies first, which would store a JSON string instead.
export const objectJson = <T>(name?: string) =>
  customType<{ data: T; driverData: T }>({
    dataType: () => "jsonb",
  })(name ?? "");
