import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Code,
  Copy,
  Download,
  Eye,
  FolderOpen,
  Link2,
  Pencil,
  Trash2,
} from "lucide-react";

import { Badge } from "./badge";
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
      <ContextMenuTrigger className="flex w-72 max-w-full flex-col gap-2 rounded-md border bg-card p-4 hover:bg-highlight">
        <span className="flex items-center gap-2 font-mono text-mono-sm text-subtle-foreground">
          <span className="flex size-5 items-center justify-center rounded-xs bg-space-cornflower text-space-foreground">
            <Code className="size-3.5" />
          </span>{" "}
          RECIPE · Engineering
        </span>
        <span className="text-title font-semibold">
          Optimistic list reorder
        </span>
        <span className="text-body-sm text-muted-foreground">
          Swap rows locally, roll back if the mutation fails.
        </span>
        <span className="flex gap-2">
          <Badge>Preference</Badge>
          <Badge className="font-mono">reorder.tsx</Badge>
        </span>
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
              <span
                aria-hidden="true"
                className="size-3.5 shrink-0 rounded-xs bg-space-mint"
              />
              Skills
            </ContextMenuCheckboxItem>
            <ContextMenuCheckboxItem>
              <span
                aria-hidden="true"
                className="size-3.5 shrink-0 rounded-xs bg-space-mint"
              />
              Prompts
            </ContextMenuCheckboxItem>
            <ContextMenuCheckboxItem>
              <span
                aria-hidden="true"
                className="size-3.5 shrink-0 rounded-xs bg-space-cornflower"
              />
              Code review
            </ContextMenuCheckboxItem>
            <ContextMenuCheckboxItem>
              <span
                aria-hidden="true"
                className="size-3.5 shrink-0 rounded-xs bg-space-orchid"
              />
              Type
            </ContextMenuCheckboxItem>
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
