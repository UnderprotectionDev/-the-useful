// oxlint-disable-next-line eslint/no-restricted-imports -- The status page exercises a native Start call to read the Bun runtime version.
import { createServerFn } from "@tanstack/react-start";

export const getRuntime = createServerFn({ method: "GET" }).handler(() => ({
  runtime: "Bun",
  version: Bun.version,
}));
