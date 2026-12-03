import { fileURLToPath } from "node:url";

import type { StorybookConfig } from "@storybook/react-vite";

const config: StorybookConfig = {
  framework: {
    name: "@storybook/react-vite",
    options: {
      builder: {
        viteConfigPath: fileURLToPath(
          new URL("vite.config.ts", import.meta.url)
        ),
      },
    },
  },
  stories: [
    "../src/**/*.stories.@(ts|tsx)",
    "./**/*.stories.@(ts|tsx)",
    "./**/*.mdx",
  ],
  addons: [
    "@storybook/addon-docs",
    "@storybook/addon-a11y",
    "@storybook/addon-vitest",
  ],
  staticDirs: [{ from: "../public/fonts", to: "/fonts" }],
  features: { docgenServer: false },
  // TS 7.0 lacks the metadata API needed by server docgen. Revisit on TS 7.1.
  // oxlint-disable-next-line typescript/no-deprecated -- Temporary Storybook 11 compatibility.
  typescript: { reactDocgen: "react-docgen" },
};

export default config;
