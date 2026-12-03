import type { Meta, StoryObj } from "@storybook/react-vite";

import {
  MessageScrollerProvider,
  MessageScroller,
  MessageScrollerViewport,
  MessageScrollerContent,
  MessageScrollerItem,
} from "./message-scroller";

const meta = {
  title: "Components/Message Scroller",
  component: MessageScroller,
} satisfies Meta<typeof MessageScroller>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Conversation: Story = {
  render: () => (
    <MessageScrollerProvider>
      <MessageScroller>
        <MessageScrollerViewport className="h-48">
          <MessageScrollerContent>
            {["Captured", "Reviewed", "Saved"].map((text) => (
              <MessageScrollerItem key={text}>{text}</MessageScrollerItem>
            ))}
          </MessageScrollerContent>
        </MessageScrollerViewport>
      </MessageScroller>
    </MessageScrollerProvider>
  ),
};
