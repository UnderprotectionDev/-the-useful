import type { Meta, StoryObj } from "@storybook/react-vite";

import {
  Menubar,
  MenubarMenu,
  MenubarTrigger,
  MenubarContent,
  MenubarItem,
} from "./menubar";

const meta = {
  title: "Components/Menubar",
  component: Menubar,
} satisfies Meta<typeof Menubar>;
export default meta;
type Story = StoryObj<typeof meta>;
export const File: Story = {
  render: () => (
    <Menubar>
      <MenubarMenu>
        <MenubarTrigger>File</MenubarTrigger>
        <MenubarContent>
          <MenubarItem>Download files</MenubarItem>
          <MenubarItem>Copy for agent</MenubarItem>
        </MenubarContent>
      </MenubarMenu>
    </Menubar>
  ),
};
