import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";

const resizableRows = [
  {
    title: "search_items",
    age: "2d",
    kind: "ENGINEERING · MCP TOOL",
    body: "Full-text search across the Library. Returns Items with their Space and reverification state.",
  },
  {
    title: "Optimistic list updates",
    age: "5d",
    kind: "ENGINEERING · RECIPE",
    body: "Apply the change locally, then reconcile with the server response.",
  },
  {
    title: "Prompt: summarise PR",
    age: "1w",
    kind: "AI & WORKFLOWS · REUSABLE PART",
    body: "Summarise a pull request into intent, risk and follow-ups.",
  },
  {
    title: "Empty state copy",
    age: "2w",
    kind: "PRODUCT · NOTE",
    body: "Say what is missing and offer the one action that fills it.",
  },
];

const ResizableDemo = () => {
  const [selected, setSelected] = useState(0);
  const [width, setWidth] = useState(340);
  const [dragging, setDragging] = useState(false);
  const row = resizableRows[selected] ?? resizableRows[0];
  return (
    <div className="h-[260px] min-w-0 overflow-hidden rounded-md border bg-card">
      <ResizablePanelGroup orientation="horizontal">
        <ResizablePanel
          defaultSize="340px"
          minSize="240px"
          maxSize="480px"
          onResize={(size) => {
            setWidth(Math.round(size.inPixels));
          }}
        >
          <ul className="flex flex-col p-2" aria-label="Parts">
            {resizableRows.map((item, index) => (
              <li key={item.title}>
                <button
                  type="button"
                  aria-current={index === selected ? "true" : undefined}
                  onClick={() => {
                    setSelected(index);
                  }}
                  className="flex h-8 w-full items-center justify-between gap-2 rounded-md px-2.5 text-left text-label outline-none hover:bg-highlight focus-visible:focus-ring aria-current:bg-selection aria-current:font-semibold"
                >
                  <span className="truncate">{item.title}</span>
                  <span className="shrink-0 font-mono text-mono-sm text-subtle-foreground">
                    {item.age}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </ResizablePanel>
        <ResizableHandle
          withHandle
          aria-label="Resize list"
          onPointerDown={() => {
            setDragging(true);
            window.addEventListener(
              "pointerup",
              () => {
                setDragging(false);
              },
              { once: true }
            );
          }}
          className="hover:bg-border data-[separator=active]:bg-ring [&>div]:w-3 [&>div]:items-center [&>div]:justify-center [&>div]:rounded-xs [&>div]:border [&>div]:border-border-raised [&>div]:bg-popover [&>div]:before:h-3 [&>div]:before:w-1.5 [&>div]:before:bg-[radial-gradient(circle,var(--color-foreground)_1px,transparent_1.25px)] [&>div]:before:bg-size-[3px_4px] [&>div]:before:content-[''] data-[separator=active]:[&>div]:border-ring data-[separator=active]:[&>div]:opacity-100 data-[separator=focus]:[&>div]:opacity-100"
        />
        <ResizablePanel minSize="120px">
          <div className="flex h-full min-w-0 flex-col gap-2 overflow-hidden px-6 py-5">
            <p className="font-mono text-mono-sm text-subtle-foreground">
              {row?.kind}
            </p>
            <p className="text-title font-medium wrap-anywhere">{row?.title}</p>
            <p className="text-body-sm text-muted-foreground">{row?.body}</p>
            <p
              className="font-mono text-mono-sm text-subtle-foreground"
              aria-live="polite"
            >
              {dragging ? "DRAGGING" : "WIDTH"} · {width}px · min 240 / max 480
            </p>
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
};

const meta = { title: "Components/Resizable" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
export const Panels: Story = { render: () => <ResizableDemo /> };
