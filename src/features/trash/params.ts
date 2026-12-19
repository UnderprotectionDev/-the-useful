import { z } from "zod";

export const trashSearch = z.object({
  was: z.enum(["active", "archived"]).optional().catch(undefined),
});
