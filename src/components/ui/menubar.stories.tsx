import type { Meta, StoryObj } from "@storybook/react-vite";
import { Trash2 } from "lucide-react";
import { expect, screen } from "storybook/test";

import {
  Menubar,
  MenubarMenu,
  MenubarTrigger,
  MenubarContent,
  MenubarItem,
  MenubarSeparator,
} from "./menubar";

const meta = {
  title: "Components/Menubar",
  component: Menubar,
} satisfies Meta<typeof Menubar>;
export default meta;
type Story = StoryObj<typeof meta>;
export const File: Story = {
  render: () => (
    <Menubar className="w-fit bg-card">
      <span className="px-2 text-label font-semibold">Useful Parts</span>
      <MenubarMenu>
        <MenubarTrigger>Library</MenubarTrigger>
        <MenubarContent>
          <MenubarItem>All Items</MenubarItem>
          <MenubarItem>Inbox</MenubarItem>
        </MenubarContent>
      </MenubarMenu>
      <MenubarMenu>
        <MenubarTrigger>Item</MenubarTrigger>
        <MenubarContent className="w-60">
          <MenubarItem>Capture to Inbox…</MenubarItem>
          <MenubarItem>Copy for agent</MenubarItem>
          <MenubarItem>Mark as reviewed</MenubarItem>
          <MenubarSeparator />
          <MenubarItem variant="destructive">
            <Trash2 /> Move to Trash
          </MenubarItem>
        </MenubarContent>
      </MenubarMenu>
      <MenubarMenu>
        <MenubarTrigger>View</MenubarTrigger>
        <MenubarContent>
          <MenubarItem>Gallery</MenubarItem>
          <MenubarItem>List</MenubarItem>
        </MenubarContent>
      </MenubarMenu>
      <MenubarMenu>
        <MenubarTrigger>Help</MenubarTrigger>
        <MenubarContent>
          <MenubarItem>Documentation</MenubarItem>
        </MenubarContent>
      </MenubarMenu>
    </Menubar>
  ),
};
export const Opened: Story = {
  ...File,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("menuitem", { name: /^Item$/u }));
    await expect(
      await screen.findByRole("menuitem", { name: "Copy for agent" })
    ).toBeVisible();
  },
};
