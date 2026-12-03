import type { Meta, StoryObj } from "@storybook/react-vite";

import { DirectionProvider } from "./direction";

const meta = { title: "Components/Direction" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
export const RightToLeft: Story = {
  render: () => (
    <DirectionProvider direction="rtl">
      <div dir="rtl">مكتبة شخصية</div>
    </DirectionProvider>
  ),
};
