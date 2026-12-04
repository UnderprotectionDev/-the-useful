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
import { expect, screen } from "storybook/test";

import { Button } from "./button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "./dropdown-menu";

const stances = [
  "Unspecified",
  "Inspiration",
  "Preference",
  "Rule",
  "Alternative",
  "Avoid",
];

// Same action set as the Item Context Menu; the destructive item goes last.
const meta = {
  title: "Components/Dropdown Menu",
  component: DropdownMenu,
} satisfies Meta<typeof DropdownMenu>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Actions: Story = {
  render: () => (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" />}>
        More actions
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-[240px]">
        <DropdownMenuItem>
          <Eye />
          Open
        </DropdownMenuItem>
        <DropdownMenuItem>
          <Copy />
          Copy for agent
        </DropdownMenuItem>
        <DropdownMenuItem>
          <Download />
          Download files
        </DropdownMenuItem>
        <DropdownMenuItem>
          <Link2 />
          Copy link
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <FolderOpen />
            Manage memberships
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuCheckboxItem defaultChecked>
              <span
                aria-hidden="true"
                className="size-3.5 shrink-0 rounded-xs bg-space-mint"
              />
              Skills
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem>
              <span
                aria-hidden="true"
                className="size-3.5 shrink-0 rounded-xs bg-space-mint"
              />
              Prompts
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem>
              <span
                aria-hidden="true"
                className="size-3.5 shrink-0 rounded-xs bg-space-cornflower"
              />
              Code review
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem>
              <span
                aria-hidden="true"
                className="size-3.5 shrink-0 rounded-xs bg-space-orchid"
              />
              Type
            </DropdownMenuCheckboxItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Pencil />
            Edit Stance
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuRadioGroup defaultValue="Rule">
              {stances.map((stance) => (
                <DropdownMenuRadioItem key={stance} value={stance}>
                  {stance}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive">
          <Trash2 />
          Move to Trash
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  ),
};

export const Opened: Story = {
  ...Actions,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "More actions" }));
    await expect(await screen.findByRole("menu")).toBeVisible();
  },
};
