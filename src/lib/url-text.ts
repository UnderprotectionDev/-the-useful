import { z } from "zod";

// The router reads an unquoted number, `true` or `null` in an address as that
// value. A text field accepts this too, and reads it back as text.
export const untypedUrlText = z
  .union([z.number(), z.boolean(), z.null()])
  .transform(String);

/** Reads address values as JSON, except a number JSON would rewrite (`1e5`). */
export const parseUrlValue = (value: string): unknown => {
  const parsed: unknown = JSON.parse(value);
  return typeof parsed === "number" && String(parsed) !== value
    ? value
    : parsed;
};
