import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor } from "storybook/test";

import {
  NavigationMenu,
  NavigationMenuList,
  NavigationMenuItem,
  NavigationMenuTrigger,
  NavigationMenuContent,
  NavigationMenuLink,
} from "./navigation-menu";

const docs = [
  {
    title: "Getting started",
    description: "Capture your first Item in two minutes.",
    href: "#getting-started",
  },
  {
    title: "Spaces & Collections",
    description: "How the hierarchy maps to your work.",
    href: "#spaces",
  },
  {
    title: "Stance & Maturity",
    description: "Tell agents how far to trust an Item.",
    href: "#stance",
  },
  {
    title: "Agent permissions",
    description: "What agents can read and create.",
    href: "#permissions",
  },
];
const meta = {
  title: "Components/Navigation Menu",
  component: NavigationMenu,
  parameters: {
    a11y: {
      context: {
        // Base UI's empty sentinels immediately redirect focus. See
        // https://www.w3.org/WAI/standards-guidelines/act/rules/6cfa84/
        // (passed example 4) and https://github.com/mui/base-ui/issues/4668.
        // The raw browser test still checks every rule on the whole document.
        exclude: [
          'span[data-base-ui-focus-guard][aria-hidden="true"][tabindex="0"]:empty',
        ],
      },
    },
  },
} satisfies Meta<typeof NavigationMenu>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Documentation: Story = {
  render: () => (
    <NavigationMenu
      aria-label="Documentation navigation"
      className="rounded-md border bg-card px-2"
    >
      <NavigationMenuList>
        <NavigationMenuItem>
          <span className="px-2 text-label font-semibold">
            The Useful Parts
          </span>
        </NavigationMenuItem>
        <NavigationMenuItem>
          <NavigationMenuTrigger>Docs</NavigationMenuTrigger>
          <NavigationMenuContent className="grid w-[460px] max-w-[calc(100vw-32px)] grid-cols-2 gap-1 p-1.5">
            {docs.map(({ title, description, href }) => (
              <NavigationMenuLink
                href={href}
                key={href}
                className="flex-col items-start gap-0.5"
              >
                <span className="font-semibold">{title}</span>
                <span className="text-body-sm text-muted-foreground">
                  {description}
                </span>
              </NavigationMenuLink>
            ))}
          </NavigationMenuContent>
        </NavigationMenuItem>
        <NavigationMenuItem>
          <NavigationMenuTrigger>MCP</NavigationMenuTrigger>
          <NavigationMenuContent>
            <NavigationMenuLink href="#mcp">MCP overview</NavigationMenuLink>
          </NavigationMenuContent>
        </NavigationMenuItem>
        <NavigationMenuItem>
          <NavigationMenuLink href="#changelog">Changelog</NavigationMenuLink>
        </NavigationMenuItem>
      </NavigationMenuList>
    </NavigationMenu>
  ),
};

export const Opened: Story = {
  ...Documentation,
  play: async ({ canvas, userEvent }) => {
    const docsTrigger = canvas.getByRole("button", { name: "Docs" });
    await userEvent.tab();
    await expect(docsTrigger).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await waitFor(async () => {
      await expect(
        screen.getByRole("link", { name: /Getting started/u })
      ).toBeVisible();
    });
  },
};
