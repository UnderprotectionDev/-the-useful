import type { Meta, StoryObj } from "@storybook/react-vite";

import { Message, MessageContent, MessageHeader } from "./message";

const meta = {
  title: "Components/Message",
  component: Message,
} satisfies Meta<typeof Message>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Note: Story = {
  render: () => (
    <Message>
      <MessageHeader>Codex</MessageHeader>
      <MessageContent>Revised its own Raw Item search_items.</MessageContent>
    </Message>
  ),
};
