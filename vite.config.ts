import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

const immutable = "public, max-age=31536000, immutable";

export default defineConfig({
  plugins: [
    devtools({
      removeDevtoolsOnBuild: true,
      eventBusConfig: { enabled: false },
      consolePiping: { enabled: false },
    }),
    tailwindcss(),
    tanstackStart({
      importProtection: {
        behavior: "error",
        client: { files: ["**/*.server.*", "**/server/**", "**/db/**"] },
        server: { files: ["**/*.client.*"] },
      },
      router: {
        codeSplittingOptions: {
          // The plugin keeps pending components in the entry by default, along
          // with every feature module they import.
          defaultBehavior: [
            ["component"],
            ["pendingComponent"],
            ["errorComponent"],
            ["notFoundComponent"],
          ],
        },
      },
    }),
    nitro({
      preset: "bun",
      compressPublicAssets: { gzip: true, brotli: true },
      routeRules: {
        "/fonts/**": {
          headers: {
            "cache-control": immutable,
            // Sandboxed previews have an opaque origin and still use the app font.
            "access-control-allow-origin": "*",
          },
        },
      },
    }),
    react(),
    babel({ presets: [reactCompilerPreset()] }),
  ],
  server: {
    // Vite turns this on when an AI agent starts it. That changes the plugin
    // list, so agent and terminal servers would discard each other's
    // dependency cache and break open pages.
    forwardConsole: false,
    warmup: {
      clientFiles: [
        "./src/features/items/ui/forms/edit-item-form.tsx",
        "./src/features/items/ui/components/editor/shared-editor.client.tsx",
      ],
    },
  },
  resolve: { tsconfigPaths: true },
  optimizeDeps: { exclude: ["bun"] },
  ssr: { external: ["bun"] },
});
