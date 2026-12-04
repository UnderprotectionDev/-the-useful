import type { Meta, StoryObj } from "@storybook/react-vite";
import { CheckCircle, TriangleAlert, CircleAlert, Info } from "lucide-react";

import { Alert, AlertTitle, AlertDescription } from "./alert";

const meta = {
  title: "Components/Alert",
  component: Alert,
  argTypes: {
    variant: {
      description: "Status tone shown by the icon colour.",
      control: false,
      table: {
        type: {
          summary: '"default" | "info" | "warning" | "success" | "destructive"',
        },
        defaultValue: { summary: '"default"' },
      },
    },
  },
} satisfies Meta<typeof Alert>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Success: Story = {
  render: () => (
    <Alert variant="success">
      <CheckCircle />
      <AlertTitle>Imported from Raindrop</AlertTitle>
      <AlertDescription>24 Items added to the Library.</AlertDescription>
    </Alert>
  ),
};
export const Warning: Story = {
  render: () => (
    <Alert variant="warning">
      <TriangleAlert />
      <AlertTitle>Needs reverification</AlertTitle>
      <AlertDescription>The source has changed.</AlertDescription>
    </Alert>
  ),
};
export const Error: Story = {
  render: () => (
    <Alert variant="destructive">
      <CircleAlert />
      <AlertTitle>Could not reach Codex</AlertTitle>
      <AlertDescription>Try again later.</AlertDescription>
    </Alert>
  ),
};
export const Information: Story = {
  render: () => (
    <Alert variant="info">
      <Info />
      <AlertTitle>Saved as Raw</AlertTitle>
      <AlertDescription>Review this Item when ready.</AlertDescription>
    </Alert>
  ),
};
