import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { expect } from "storybook/test";

import { Button } from "@/components/ui/button";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
} from "@/components/ui/pagination";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 40;

const TOTAL = 248;

const PAGES = Math.ceil(TOTAL / PAGE_SIZE);

const visiblePages = (page: number): (number | "gap")[] => {
  const wanted = [...new Set([1, 2, 3, page - 1, page, page + 1, PAGES])]
    .filter((value) => value >= 1 && value <= PAGES)
    // oxlint-disable-next-line unicorn/no-array-sort -- sorting a fresh copy
    .sort((a, b) => a - b);
  return wanted.flatMap((value, index): (number | "gap")[] => {
    const previous = wanted[index - 1];
    return previous !== undefined && value - previous > 1
      ? ["gap", value]
      : [value];
  });
};

const PaginationLive = () => {
  const [page, setPage] = useState(1);
  const first = (page - 1) * PAGE_SIZE + 1;
  const last = Math.min(page * PAGE_SIZE, TOTAL);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-card px-4 py-3">
      <p
        className="font-mono text-mono-sm text-subtle-foreground"
        aria-live="polite"
      >
        Showing {first}–{last} of {TOTAL}
      </p>
      <Pagination aria-label="All Items pages" className="mx-0 w-auto">
        <PaginationContent className="gap-1">
          <PaginationItem>
            <Button
              variant="ghost"
              className="gap-1.5 px-2.5 font-normal"
              disabled={page === 1}
              onClick={() => {
                setPage(page - 1);
              }}
            >
              <ChevronLeft
                className="size-3.5"
                strokeWidth={2}
                aria-hidden="true"
              />
              <span className="sr-only sm:not-sr-only">Previous</span>
            </Button>
          </PaginationItem>
          {visiblePages(page).map((value, index) =>
            value === "gap" ? (
              <PaginationItem
                // oxlint-disable-next-line react/no-array-index-key -- gaps have no identity of their own
                key={`gap-${index}`}
                aria-hidden="true"
                className="flex size-8 items-center justify-center font-mono text-mono text-subtle-foreground"
              >
                …
              </PaginationItem>
            ) : (
              <PaginationItem key={value}>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Page ${value}`}
                  aria-current={value === page ? "page" : undefined}
                  onClick={() => {
                    setPage(value);
                  }}
                  className={cn(
                    "font-mono text-mono font-normal text-muted-foreground hover:text-foreground",
                    value === page &&
                      "bg-selection font-medium text-foreground hover:bg-selection"
                  )}
                >
                  {value}
                </Button>
              </PaginationItem>
            )
          )}
          <PaginationItem>
            <Button
              variant="ghost"
              className="gap-1.5 px-2.5 font-normal"
              disabled={page === PAGES}
              onClick={() => {
                setPage(page + 1);
              }}
            >
              <span className="sr-only sm:not-sr-only">Next</span>
              <ChevronRight
                className="size-3.5"
                strokeWidth={2}
                aria-hidden="true"
              />
            </Button>
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  );
};

const meta = {
  title: "Components/Pagination",
  component: Pagination,
} satisfies Meta<typeof Pagination>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Pages: Story = { render: () => <PaginationLive /> };

export const NextPage: Story = {
  ...Pages,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Next" }));
    await expect(
      canvas.getByRole("button", { name: "Page 2" })
    ).toHaveAttribute("aria-current", "page");
  },
};
