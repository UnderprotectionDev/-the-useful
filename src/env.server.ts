import "@tanstack/react-start/server-only";
import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

export const serverEnv = createEnv({
  server: {
    PRIVATE_STORAGE_DIR: z.string().min(1).optional(),
    DATABASE_URL: z.string().min(1).optional(),
    BETTER_AUTH_SECRET: z.string().min(32).optional(),
    BETTER_AUTH_URL: z.url().optional(),
    GOOGLE_CLIENT_ID: z.string().min(1).optional(),
    GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
    OWNER_GOOGLE_EMAIL: z.email().optional(),
    OWNER_GOOGLE_SUBJECT: z.string().min(1).optional(),
    OWNER_ID: z.string().min(1).optional(),
    NODE_ENV: z
      .enum(["development", "production", "test"])
      .default("development"),
  },
  runtimeEnv: Bun.env,
  emptyStringAsUndefined: true,
});
