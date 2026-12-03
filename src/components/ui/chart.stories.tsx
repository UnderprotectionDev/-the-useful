import type { Meta, StoryObj } from "@storybook/react-vite";
import type { BarShapeProps } from "recharts";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Rectangle,
  XAxis,
  YAxis,
} from "recharts";

import { ChartContainer } from "@/components/ui/chart";
import type { ChartConfig } from "@/components/ui/chart";
import { cn } from "@/lib/utils";

const partsByKind = [
  { kind: "Code", count: 91, fill: "var(--chart-1)" },
  { kind: "Screens", count: 64, fill: "var(--chart-2)" },
  { kind: "Docs", count: 38, fill: "var(--chart-3)" },
  { kind: "Principles", count: 33, fill: "var(--chart-4)" },
  { kind: "Skills", count: 22, fill: "var(--chart-5)" },
];

const itemsPerWeek = [
  { week: "Oct 12", count: 12 },
  { week: "Oct 19", count: 18 },
  { week: "Oct 26", count: 9 },
  { week: "Nov 2", count: 22 },
  { week: "Nov 9", count: 27 },
  { week: "Nov 16", count: 15 },
  { week: "Nov 23", count: 31 },
  { week: "Nov 30", count: 24 },
];

const partsConfig = {
  count: { label: "Parts" },
} satisfies ChartConfig;

const weeksConfig = {
  count: { label: "Items added", color: "var(--chart-1)" },
} satisfies ChartConfig;

const barShape = (props: BarShapeProps) => (
  <Rectangle {...props} fill={partsByKind[props.index]?.fill} />
);

const KindTick = ({
  y,
  payload,
}: {
  y?: number | string;
  payload?: { value: string };
}) => (
  <text
    x={0}
    y={Number(y ?? 0)}
    dy={4}
    textAnchor="start"
    className="fill-muted-foreground text-body-sm"
  >
    {payload?.value}
  </text>
);

const WeekTick = ({
  x,
  y,
  payload,
  index,
}: {
  x?: number | string;
  y?: number | string;
  payload?: { value: string };
  index?: number;
}) => (
  <text
    x={Number(x ?? 0)}
    y={Number(y ?? 0)}
    dy={14}
    textAnchor="middle"
    className={cn(
      "fill-subtle-foreground font-mono text-mono-sm",
      (index ?? 0) % 2 === 1 && "max-sm:hidden"
    )}
  >
    {payload?.value}
  </text>
);

const LastDot = ({
  cx,
  cy,
  index,
}: {
  cx?: number;
  cy?: number;
  index?: number;
}) =>
  index === itemsPerWeek.length - 1 ? (
    <circle
      cx={cx}
      cy={cy}
      r={4}
      fill="var(--chart-1)"
      stroke="var(--card)"
      strokeWidth={2}
    />
  ) : null;

const chartCard =
  "flex min-w-0 flex-1 flex-col gap-5 rounded-md border bg-card p-4 sm:p-6";

const ChartCardHeader = ({ title, meta }: { title: string; meta: string }) => (
  <div className="flex flex-wrap items-baseline justify-between gap-2">
    <h4 className="text-title font-semibold">{title}</h4>
    <span className="font-mono text-mono-sm text-muted-foreground">{meta}</span>
  </div>
);

const PartsByKindChart = () => (
  <figure
    className={chartCard}
    aria-label="Parts by kind: Code 91, Screens 64, Docs 38, Principles 33, Skills 22"
  >
    <ChartCardHeader title="Parts by kind" meta="248 total" />
    <ChartContainer
      config={partsConfig}
      className="aspect-auto h-[170px] w-full"
    >
      <BarChart
        data={partsByKind}
        layout="vertical"
        margin={{ top: 0, right: 32, bottom: 0, left: 0 }}
        barCategoryGap={7}
      >
        <XAxis type="number" hide domain={[0, "dataMax"]} />
        <YAxis
          type="category"
          dataKey="kind"
          width={96}
          axisLine={false}
          tickLine={false}
          tick={<KindTick />}
        />
        <Bar
          dataKey="count"
          barSize={20}
          radius={4}
          isAnimationActive={false}
          shape={barShape}
        >
          <LabelList
            dataKey="count"
            position="right"
            offset={12}
            className="fill-foreground font-mono text-mono-sm"
          />
        </Bar>
      </BarChart>
    </ChartContainer>
    <p className="text-caption text-subtle-foreground">
      Bars start at zero and are sorted by value. Each kind keeps its chart
      colour on every screen.
    </p>
  </figure>
);

const ItemsPerWeekChart = () => (
  <figure
    className={chartCard}
    aria-label="Items added per week from Oct 12 to Nov 30: 12, 18, 9, 22, 27, 15, 31, 24"
  >
    <ChartCardHeader title="Items added per week" meta="158 · last 8 weeks" />
    <ChartContainer
      config={weeksConfig}
      className="aspect-auto h-[240px] w-full"
    >
      <AreaChart
        data={itemsPerWeek}
        margin={{ top: 24, right: 24, bottom: 0, left: 0 }}
      >
        <CartesianGrid vertical={false} stroke="var(--divider)" />
        <YAxis
          domain={[0, 30]}
          ticks={[0, 10, 20, 30]}
          width={22}
          axisLine={false}
          tickLine={false}
          tick={{
            className: "fill-subtle-foreground font-mono text-mono-sm",
          }}
        />
        <XAxis
          dataKey="week"
          interval={0}
          height={28}
          axisLine={{ stroke: "var(--border)" }}
          tickLine={false}
          tick={<WeekTick />}
        />
        <Area
          type="linear"
          dataKey="count"
          stroke="var(--chart-1)"
          strokeWidth={2}
          fill="var(--chart-1)"
          fillOpacity={0.14}
          dot={<LastDot />}
          activeDot={false}
          isAnimationActive={false}
        >
          <LabelList
            dataKey="count"
            position="top"
            offset={10}
            className="fill-foreground font-mono text-mono-sm"
          />
        </Area>
      </AreaChart>
    </ChartContainer>
  </figure>
);

const meta = { title: "Components/Chart" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
export const Parts: Story = { render: () => <PartsByKindChart /> };
export const Weekly: Story = { render: () => <ItemsPerWeekChart /> };
