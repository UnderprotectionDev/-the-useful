import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { expect, within } from "storybook/test";

import type { ItemSuccessor } from "@/features/items/schemas";

import { SupersededNotice } from "./assessment-notice";

// The notice links to Items, so it needs a router around it.
const withRouter: Decorator = (Story) => (
  <RouterProvider
    router={createRouter({
      routeTree: createRootRoute({ component: Story }),
      history: createMemoryHistory({ initialEntries: ["/"] }),
    })}
  />
);

const successor: ItemSuccessor = {
  id: "00000000-0000-4000-8000-000000000001",
  title: "Five lives per run",
  scope: null,
  lifecycle: "active",
  validity: "unspecified",
  origin: "user",
};

const meta = {
  title: "Items/Superseded notice",
  component: SupersededNotice,
  args: { successors: [successor] },
  decorators: [
    (Story) => (
      <div className="max-w-[760px]">
        <Story />
      </div>
    ),
    withRouter,
  ],
} satisfies Meta<typeof SupersededNotice>;
export default meta;
type Story = StoryObj<typeof meta>;

export const OneSuccessor: Story = {
  play: async ({ canvas, userEvent }) => {
    const notice = await canvas.findByRole("region", { name: "Superseded" });
    const link = within(notice).getByRole("link", {
      name: "Five lives per run",
    });
    await expect(link).toHaveAttribute("href", `/items/${successor.id}`);
    await userEvent.tab();
    await expect(link).toHaveFocus();
    await expect(notice).not.toHaveTextContent(/Applies to|Added by|Archived/u);
  },
};

export const SeveralSuccessors: Story = {
  args: {
    successors: [
      { ...successor, scope: "Mobile only", origin: "agent:Codex" },
      {
        ...successor,
        id: "00000000-0000-4000-8000-000000000002",
        title: "Lives by difficulty",
        lifecycle: "archived",
        validity: "deprecated",
      },
    ],
  },
  play: async ({ canvas }) => {
    const [first, second] = await canvas.findAllByRole("listitem");
    await expect(first).toHaveTextContent(
      "Use Five lives per run instead.Applies to Mobile onlyAdded by Codex"
    );
    await expect(second).toHaveTextContent(
      "Use Lives by difficulty instead.Archived · Deprecated"
    );
  },
};

export const LongTextOnNarrowScreen: Story = {
  args: {
    successors: [
      {
        ...successor,
        title: "Unbroken".repeat(30),
        scope: "src/features/".repeat(20),
        origin: `agent:${"Connection".repeat(10)}`,
      },
    ],
  },
  decorators: [
    (Story) => (
      <div className="w-[320px]">
        <Story />
      </div>
    ),
  ],
  play: async ({ canvas }) => {
    const notice = await canvas.findByRole("region", { name: "Superseded" });
    await expect(notice.getBoundingClientRect().width).toBeLessThanOrEqual(320);
    await expect(notice.scrollWidth).toBeLessThanOrEqual(notice.clientWidth);
  },
};
