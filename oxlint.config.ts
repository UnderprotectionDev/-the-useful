import { readdirSync } from "node:fs";

import { defineConfig } from "oxlint";
import type { OxlintOverride } from "oxlint";
import core from "ultracite/oxlint/core";
import react from "ultracite/oxlint/react";
import tanstack from "ultracite/oxlint/tanstack";
import doctor from "ultracite/oxlint/tanstack/js-plugins";

const features = readdirSync(new URL("src/features", import.meta.url), {
  withFileTypes: true,
})
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

const webTransportImports = [
  {
    group: ["@tanstack/react-start", "@tanstack/start-client-core"],
    importNames: ["createServerFn"],
    message: "Expose web domain operations through a feature oRPC procedure.",
  },
  {
    group: ["@orpc/client"],
    importNames: ["createORPCClient"],
    message: "Use the shared rpc client or rpcQuery helpers.",
  },
];

const featureInterface =
  "Use the owning feature's schemas, params or public interface.";

export default defineConfig({
  env: core.env,
  extends: [core, react, tanstack],
  jsPlugins: [
    ...doctor.jsPlugins,
    { name: "shadcn", specifier: "@shadcn/lint" },
    { name: "landmines", specifier: "@interfere/landmines" },
    { name: "useful-parts", specifier: "./scripts/oxlint/boundaries.ts" },
  ],
  ignorePatterns: [
    ...core.ignorePatterns,
    "**/test-results",
    "**/playwright-report",
    "**/storybook-static",
  ],
  rules: {
    ...Object.fromEntries(
      Object.keys(doctor.rules).map(
        (rule) =>
          [
            rule,
            process.env.REACT_DOCTOR_SEPARATE_JOB === "true" ? "off" : "warn",
          ] as const
      )
    ),
    "shadcn/no-raw-colors": "warn",
    "shadcn/no-inline-styles": "warn",
    "import/no-cycle": "error",
    "useful-parts/no-server-import-in-client": "error",
  },
  overrides: [
    {
      files: ["**/*.test.{ts,tsx}", "**/*.spec.ts"],
      rules: {
        "landmines/no-fixed-sleep": "warn",
        "landmines/no-flake-masking": "warn",
      },
    },
    {
      files: ["src/routes/**/*.{ts,tsx}"],
      rules: {
        "eslint/no-restricted-imports": [
          "error",
          {
            patterns: [
              "@/db/**",
              "@/features/*/server/**",
              ...webTransportImports,
            ],
          },
        ],
      },
    },
    {
      files: ["src/{hooks,lib,server}/**/*.{ts,tsx}"],
      rules: {
        "eslint/no-restricted-imports": [
          "error",
          {
            patterns: [
              "@/routes/**",
              {
                group: [
                  "@/features/**",
                  "!@/features/*/schemas",
                  "!@/features/*/params",
                  "!@/features/*/public",
                  "!@/features/*/public.server",
                  "!@/features/*/procedures.server",
                ],
                message: featureInterface,
              },
            ],
          },
        ],
      },
    },
    {
      files: [
        "src/{components,features,hooks,lib,routes,server}/**/*.{ts,tsx}",
      ],
      rules: { "import/no-relative-parent-imports": "error" },
    },
    {
      files: ["src/components/**/*.{ts,tsx}"],
      rules: {
        "eslint/no-restricted-imports": [
          "error",
          {
            patterns: [
              "@/features/**",
              "@/lib/orpc/**",
              "@/server/**",
              "@/db/**",
              "@/routes/**",
            ],
          },
        ],
      },
    },
    ...features.map((feature): OxlintOverride => {
      const root = `src/features/${feature}`;
      const patterns = [
        ...webTransportImports,
        "@/routes/**",
        "@/server/orpc/**",
        "@/server/mcp/**",
        {
          group: [
            "@/features/**",
            `!@/features/${feature}/**`,
            "!@/features/*/schemas",
            "!@/features/*/params",
            "!@/features/*/public",
            "!@/features/*/public.server",
          ],
          message: featureInterface,
        },
      ];
      return {
        files: [`${root}/**/*.{ts,tsx}`],
        rules: { "eslint/no-restricted-imports": ["error", { patterns }] },
      };
    }),
  ],
});
