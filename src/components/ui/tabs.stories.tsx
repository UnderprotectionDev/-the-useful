import type { Meta, StoryObj } from "@storybook/react-vite";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

const lineTrigger =
  "flex-none rounded-xs px-0 pb-2 font-normal text-muted-foreground group-data-[variant=line]/tabs-list:h-auto hover:text-foreground hover:after:bg-border-raised hover:after:opacity-100 data-active:font-semibold data-active:after:bg-foreground after:rounded-[2px]";

const LineTabsLive = () => (
  <Tabs defaultValue="files">
    <TabsList
      variant="line"
      aria-label="Item views"
      className="w-full flex-wrap items-end justify-start gap-x-6 gap-y-3 border-b border-divider group-data-[orientation=horizontal]/tabs:h-auto"
    >
      <TabsTrigger value="files" className={lineTrigger}>
        Files
      </TabsTrigger>
      <TabsTrigger value="notes" className={lineTrigger}>
        Notes
      </TabsTrigger>
      <TabsTrigger value="relationships" className={lineTrigger}>
        Relationships
      </TabsTrigger>
      <TabsTrigger value="history" className={cn(lineTrigger, "gap-1.5")}>
        History
        <span className="font-mono text-mono-sm font-normal text-subtle-foreground">
          3
        </span>
      </TabsTrigger>
      <TabsTrigger value="agent-log" disabled className={lineTrigger}>
        Agent log
      </TabsTrigger>
    </TabsList>
  </Tabs>
);

const segmentList =
  "h-auto gap-0.5 rounded-md border bg-card p-0.5 group-data-[orientation=horizontal]/tabs:h-auto";

const segmentTrigger =
  "h-7 flex-none gap-1.5 px-3 font-normal text-muted-foreground hover:text-foreground data-active:font-semibold";

const SegmentedTabs = () => (
  <div className="flex flex-wrap items-center gap-4">
    <Tabs defaultValue="proposals">
      <TabsList aria-label="Filter Inbox" className={segmentList}>
        <TabsTrigger value="proposals" className={segmentTrigger}>
          Proposals
          <span className="font-mono text-mono-sm font-normal text-subtle-foreground in-data-active:text-muted-foreground">
            3
          </span>
        </TabsTrigger>
        <TabsTrigger value="captures" className={segmentTrigger}>
          Captures
          <span className="font-mono text-mono-sm font-normal text-subtle-foreground in-data-active:text-muted-foreground">
            0
          </span>
        </TabsTrigger>
      </TabsList>
    </Tabs>
    <Tabs defaultValue="list">
      <TabsList aria-label="Layout" className={segmentList}>
        <TabsTrigger value="grid" className={segmentTrigger}>
          Grid
        </TabsTrigger>
        <TabsTrigger value="list" className={segmentTrigger}>
          List
        </TabsTrigger>
        <TabsTrigger value="compact" className={segmentTrigger}>
          Compact
        </TabsTrigger>
      </TabsList>
    </Tabs>
  </div>
);

const meta = {
  title: "Components/Tabs",
  component: Tabs,
  argTypes: {
    orientation: {
      description: "Tab list direction and arrow-key axis.",
      control: false,
      table: {
        type: { summary: '"horizontal" | "vertical"' },
        defaultValue: { summary: '"horizontal"' },
      },
    },
  },
} satisfies Meta<typeof Tabs>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Line: Story = { render: () => <LineTabsLive /> };
export const Segmented: Story = { render: () => <SegmentedTabs /> };
