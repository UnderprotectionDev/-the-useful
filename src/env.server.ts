import "@tanstack/react-start/server-only";
import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

const authFields = z.object({
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  OWNER_GOOGLE_EMAIL: z.email().optional(),
  OWNER_GOOGLE_SUBJECT: z.string().min(1).optional(),
  OWNER_ID: z.string().min(1),
});

export const serverEnv = createEnv({
  server: {
    S3_ENDPOINT: z.url().optional(),
    S3_BUCKET: z.string().min(1).optional(),
    S3_ACCESS_KEY_ID: z.string().min(1).optional(),
    S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
    ...authFields.partial().shape,
    NODE_ENV: z
      .enum(["development", "production", "test"])
      .default("development"),
  },
  runtimeEnv: Bun.env,
  emptyStringAsUndefined: true,
});

const authConfigSchema = authFields.refine(
  (config) =>
    config.OWNER_GOOGLE_SUBJECT !== undefined ||
    config.OWNER_GOOGLE_EMAIL !== undefined
);

export const getAuthConfig = () => {
  const config = authConfigSchema.safeParse(serverEnv);
  return config.success ? config.data : null;
};
