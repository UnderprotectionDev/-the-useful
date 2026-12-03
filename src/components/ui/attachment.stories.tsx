import type { Meta, StoryObj } from "@storybook/react-vite";
import { File } from "lucide-react";

import {
  Attachment,
  AttachmentMedia,
  AttachmentContent,
  AttachmentTitle,
  AttachmentDescription,
} from "./attachment";

const meta = {
  title: "Components/Attachment",
  component: Attachment,
  argTypes: {
    state: {
      description: "Upload lifecycle state.",
      control: false,
      table: {
        type: {
          summary: '"idle" | "uploading" | "processing" | "error" | "done"',
        },
        defaultValue: { summary: '"done"' },
      },
    },
    size: {
      description: "Tile density.",
      control: false,
      table: {
        type: { summary: '"default" | "sm" | "xs"' },
        defaultValue: { summary: '"default"' },
      },
    },
    orientation: {
      description: "Preview and text layout.",
      control: false,
      table: {
        type: { summary: '"horizontal" | "vertical"' },
        defaultValue: { summary: '"horizontal"' },
      },
    },
  },
} satisfies Meta<typeof Attachment>;
export default meta;
type Story = StoryObj<typeof meta>;
export const States: Story = {
  render: () => (
    <div className="flex max-w-sm flex-col gap-3">
      {(["uploading", "processing", "done", "error"] as const).map((state) => (
        <Attachment key={state} state={state}>
          <AttachmentMedia>
            <File />
          </AttachmentMedia>
          <AttachmentContent>
            <AttachmentTitle>notes.md</AttachmentTitle>
            <AttachmentDescription>{state}</AttachmentDescription>
          </AttachmentContent>
        </Attachment>
      ))}
    </div>
  ),
};
