import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const quietOutline = "bg-transparent inset-ring-border-raised";

const selectableCard =
  "flex min-w-0 flex-col gap-3 rounded-md border border-border bg-card px-2 pt-2 pb-4 text-left transition-colors duration-(--duration-fast) outline-none hover:bg-accent focus-visible:focus-ring aria-pressed:border-border-raised aria-pressed:bg-selection aria-pressed:ring-2 aria-pressed:ring-ring";

const CardRow = () => {
  const [selected, setSelected] = useState<"skill" | "dialog">("dialog");
  return (
    <div className="@container">
      <div className="grid items-start gap-5 @2xl:grid-cols-2 @4xl:grid-cols-3">
        <Card className="gap-0 py-0">
          <CardHeader className="gap-1 px-5 pt-5">
            <CardTitle>Agent connection</CardTitle>
            <CardDescription className="text-body-sm">
              Codex can read every Item and create Raw ones.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-5">
            <dl className="flex flex-col gap-2.5">
              {[
                ["Scope", "read · create Raw"],
                ["Last read", "4m ago"],
              ].map(([term, value]) => (
                <div key={term} className="flex justify-between gap-4">
                  <dt className="text-body-sm text-muted-foreground">{term}</dt>
                  <dd className="font-mono text-mono-sm leading-label">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          </CardContent>
          <CardFooter className="justify-end gap-2 border-divider bg-transparent px-5 py-3">
            <Button variant="outline" className={quietOutline}>
              Disconnect
            </Button>
            <Button variant="outline" className={quietOutline}>
              Edit scope
            </Button>
          </CardFooter>
        </Card>
        {/* oxlint-disable-next-line jsx-a11y/control-has-associated-label -- The visible card text is the button label. */}
        <button
          type="button"
          aria-pressed={selected === "skill"}
          onClick={() => {
            setSelected("skill");
          }}
          className={selectableCard}
        >
          <span className="flex h-33 shrink-0 flex-col gap-[3px] rounded-md bg-code px-4 py-3.5 font-mono text-mono-sm leading-[19px] whitespace-pre text-syntax-keyword">
            <span className="text-syntax-comment">---</span>
            <span>
              name<span className="text-syntax-comment">: </span>
              <span className="text-syntax-string">review-pr</span>
            </span>
            <span>
              allowed-tools<span className="text-syntax-comment">: </span>
              <span className="text-syntax-literal">[Read, Grep]</span>
            </span>
            <span className="text-syntax-comment">---</span>
          </span>
          <span className="flex flex-col gap-1.5 px-2">
            <span className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="font-mono text-title font-semibold">
                review-pr
              </span>
              <span className="font-mono text-mono-sm text-subtle-foreground">
                SKILL.md + 2 files
              </span>
            </span>
            <span className="text-body-sm text-muted-foreground">
              Reports findings by severity. Default state.
            </span>
          </span>
        </button>
        {/* oxlint-disable-next-line jsx-a11y/control-has-associated-label -- The visible card text is the button label. */}
        <button
          type="button"
          aria-pressed={selected === "dialog"}
          onClick={() => {
            setSelected("dialog");
          }}
          className={selectableCard}
        >
          <span className="flex h-33 shrink-0 items-center justify-center rounded-md bg-popover font-mono text-mono-sm text-subtle-foreground">
            screen · 1440 × 900
          </span>
          <span className="flex flex-col gap-1.5 px-2">
            <span className="text-title font-semibold">
              Agent review dialog
            </span>
            <span className="text-body-sm text-muted-foreground">
              Selected: selection surface + ring, no colour.
            </span>
          </span>
        </button>
      </div>
    </div>
  );
};

const meta = {
  title: "Components/Card",
  component: Card,
  argTypes: {
    size: {
      description: "Padding density.",
      control: false,
      table: {
        type: { summary: '"default" | "sm"' },
        defaultValue: { summary: '"default"' },
      },
    },
  },
} satisfies Meta<typeof Card>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Items: Story = {
  render: () => (
    <section className="flex flex-col gap-4">
      <h1 className="text-h1">Item cards</h1>
      <CardRow />
    </section>
  ),
};
