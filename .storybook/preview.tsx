import type { Preview } from "@storybook/react-vite";
import { themes } from "storybook/theming";

import { Toaster } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";

import "@/styles.css";
import "./workshop.css";

const preview: Preview = {
  // Every component gets a generated Docs page: description, props and stories.
  tags: ["autodocs"],
  beforeAll: () => {
    document.documentElement.classList.add("dark");
  },
  decorators: [
    (Story) => (
      <TooltipProvider>
        <Toaster>
          <main aria-label="Component workshop">
            <Story />
          </main>
        </Toaster>
      </TooltipProvider>
    ),
  ],
  parameters: {
    a11y: { test: "error" },
    docs: {
      theme: {
        ...themes.dark,
        appContentBg: "var(--background)",
        appPreviewBg: "var(--background)",
        fontBase: "var(--font-sans)",
        fontCode: "var(--font-mono)",
      },
    },
    backgrounds: { disable: true },
    layout: "padded",
  },
};

export default preview;
