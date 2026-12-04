import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { Label } from "./label";
import { Textarea } from "./textarea";

const meta = {
  title: "Components/Textarea",
  component: Textarea,
} satisfies Meta<typeof Textarea>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {
  render: () => (
    <Textarea
      aria-label="Why it is useful"
      placeholder="One sentence is enough."
    />
  ),
};
export const Invalid: Story = {
  render: () => (
    <Textarea aria-label="Note" aria-invalid defaultValue="Missing source" />
  ),
};
export const ReadOnly: Story = {
  render: () => (
    <Textarea
      aria-label="Note"
      readOnly
      defaultValue="Use this over the old menu crumbs."
    />
  ),
};
export const Disabled: Story = {
  render: () => (
    <Textarea
      aria-label="Note"
      disabled
      placeholder="One sentence is enough."
    />
  ),
};

const NoteExample = () => {
  const [note, setNote] = useState(
    "Use the data-slot pattern for every wrapper. Keep variants in cva, not in className strings."
  );
  return (
    <div className="flex max-w-[600px] flex-col gap-2">
      <Label htmlFor="why-note">Why it matters</Label>
      <Textarea
        id="why-note"
        aria-describedby="why-hint"
        className="min-h-24"
        value={note}
        maxLength={500}
        onChange={(event) => {
          setNote(event.target.value);
        }}
      />
      <div className="flex justify-between gap-2 text-body-sm text-muted-foreground">
        <p id="why-hint">Why you kept this. Agents read it first.</p>
        <span className="shrink-0 font-mono text-mono-sm text-subtle-foreground">
          {note.length} / 500
        </span>
      </div>
    </div>
  );
};
export const WithCount: Story = { render: () => <NoteExample /> };
