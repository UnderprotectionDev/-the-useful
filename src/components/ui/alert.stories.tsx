import type { Meta, StoryObj } from "@storybook/react-vite";
import { CheckCircle, RotateCw, CircleAlert, Info } from "lucide-react";

import { Alert, AlertAction, AlertTitle, AlertDescription } from "./alert";
import { Button } from "./button";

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
    <Alert variant="success" className="max-w-reading">
      <CheckCircle />
      <AlertTitle>Imported from Raindrop</AlertTitle>
      <AlertDescription>24 Items added to the Library.</AlertDescription>
    </Alert>
  ),
};
export const Warning: Story = {
  render: () => (
    <Alert
      variant="warning"
      className="max-w-reading has-data-[slot=alert-action]:pr-4 sm:has-data-[slot=alert-action]:pr-36"
    >
      <RotateCw />
      <AlertTitle>Needs reverification</AlertTitle>
      <AlertDescription>
        The source page changed since you saved this Item. Last checked 94d ago.
      </AlertDescription>
      <AlertAction className="static col-start-2 justify-self-start sm:absolute sm:col-auto">
        <Button variant="ghost" size="sm">
          Review source
        </Button>
      </AlertAction>
    </Alert>
  ),
};
export const Error: Story = {
  render: () => (
    <Alert
      variant="destructive"
      className="max-w-reading has-data-[slot=alert-action]:pr-4 sm:has-data-[slot=alert-action]:pr-36"
    >
      <CircleAlert />
      <AlertTitle>Agent write rejected</AlertTitle>
      <AlertDescription>
        cx-agent can read but not create Items. Turn on Create in Agent
        connections.
      </AlertDescription>
      <AlertAction className="static col-start-2 justify-self-start sm:absolute sm:col-auto">
        <Button variant="ghost" size="sm">
          Agent settings
        </Button>
      </AlertAction>
    </Alert>
  ),
};
export const Information: Story = {
  render: () => (
    <Alert variant="info" className="max-w-reading">
      <Info />
      <AlertTitle>Imported from Raindrop</AlertTitle>
      <AlertDescription>
        42 links landed in Inbox. Sort them into Spaces when you have a minute.
      </AlertDescription>
    </Alert>
  ),
};
