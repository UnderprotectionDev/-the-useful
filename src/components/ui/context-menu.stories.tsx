import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Copy,
  Download,
  Eye,
  FolderOpen,
  Link2,
  Pencil,
  Trash2,
} from "lucide-react";

import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "./context-menu";

const stances = [
  "Unspecified",
  "Inspiration",
  "Preference",
  "Rule",
  "Alternative",
  "Avoid",
];

// Same action set as the Item Dropdown Menu; the destructive item goes last.
const meta = {
  title: "Components/Context Menu",
  component: ContextMenu,
} satisfies Meta<typeof ContextMenu>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Actions: Story = {
  render: () => (
    <ContextMenu>
      <ContextMenuTrigger className="grid h-32 max-w-sm place-items-center rounded-md border">
        Right click Item
      </ContextMenuTrigger>
      <ContextMenuContent className="w-[240px]">
        <ContextMenuItem>
          <Eye />
          Open
        </ContextMenuItem>
        <ContextMenuItem>
          <Copy />
          Copy for agent
        </ContextMenuItem>
        <ContextMenuItem>
          <Download />
          Download files
        </ContextMenuItem>
        <ContextMenuItem>
          <Link2 />
          Copy link
        </ContextMenuItem>
        <ContextMenuSub>
          <ContextMenuSubTrigger>
            <FolderOpen />
            Manage memberships
          </ContextMenuSubTrigger>
          <ContextMenuSubContent>
            <ContextMenuCheckboxItem defaultChecked>
              Skills
            </ContextMenuCheckboxItem>
            <ContextMenuCheckboxItem>Prompts</ContextMenuCheckboxItem>
            <ContextMenuCheckboxItem>Code review</ContextMenuCheckboxItem>
          </ContextMenuSubContent>
        </ContextMenuSub>
        <ContextMenuSub>
          <ContextMenuSubTrigger>
            <Pencil />
            Edit Stance
          </ContextMenuSubTrigger>
          <ContextMenuSubContent>
            <ContextMenuRadioGroup defaultValue="Rule">
              {stances.map((stance) => (
                <ContextMenuRadioItem key={stance} value={stance}>
                  {stance}
                </ContextMenuRadioItem>
              ))}
            </ContextMenuRadioGroup>
          </ContextMenuSubContent>
        </ContextMenuSub>
        <ContextMenuSeparator />
        <ContextMenuItem variant="destructive">
          <Trash2 />
          Move to Trash
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  ),
};
