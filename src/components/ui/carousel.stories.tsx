import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect } from "storybook/test";

import { AspectRatio } from "@/components/ui/aspect-ratio";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import type { CarouselApi } from "@/components/ui/carousel";
import { cn } from "@/lib/utils";

const screenshots = [
  "inbox-empty.png",
  "inbox-review.png",
  "item-detail.png",
  "capture-dialog.png",
];

const ScreenshotCarousel = () => {
  const [api, setApi] = useState<CarouselApi>();
  const [current, setCurrent] = useState(0);
  const handleApi = (next: CarouselApi) => {
    setApi(next);
    next?.on("select", () => {
      setCurrent(next.selectedScrollSnap());
    });
  };
  return (
    <div className="flex flex-col gap-4 rounded-lg border bg-card p-4 sm:p-6">
      <Carousel
        setApi={handleApi}
        opts={{ align: "start" }}
        tabIndex={0}
        aria-label="Item screenshots"
        className="flex flex-col gap-4 rounded-md outline-none focus-visible:focus-ring [&>[data-slot=carousel-content]]:-mr-4 sm:[&>[data-slot=carousel-content]]:-mr-6"
      >
        <CarouselContent>
          {screenshots.map((name, index) => {
            const selected = index === current;
            return (
              <CarouselItem
                key={name}
                aria-label={`${index + 1} of ${screenshots.length}`}
                className="basis-[85%] sm:basis-[60%] lg:basis-[48%]"
              >
                <AspectRatio
                  ratio={16 / 9}
                  className={cn(
                    "flex flex-col justify-between rounded-md border p-3.5 transition-colors",
                    selected
                      ? "border-border-raised bg-accent ring-2 ring-ring ring-inset"
                      : "border-border/60 bg-accent/60"
                  )}
                >
                  <div className="flex justify-between gap-2 font-mono text-mono-sm">
                    <span className="text-muted-foreground">{name}</span>
                    {selected ? (
                      <span className="text-subtle-foreground">
                        {index + 1} / {screenshots.length}
                      </span>
                    ) : null}
                  </div>
                  <span className="font-mono text-mono-sm text-subtle-foreground">
                    16:9 · screen
                  </span>
                </AspectRatio>
              </CarouselItem>
            );
          })}
        </CarouselContent>
        <div className="flex items-center justify-between gap-4">
          <CarouselPrevious
            size="icon"
            tabIndex={-1}
            className="static inset-auto my-0 shrink-0 bg-transparent inset-ring-border-raised"
          />
          <div className="flex justify-center">
            {screenshots.map((name, index) => (
              <button
                key={name}
                type="button"
                aria-label={`Go to slide ${index + 1}`}
                aria-current={index === current ? "true" : undefined}
                onClick={() => api?.scrollTo(index)}
                className="flex size-6 items-center justify-center rounded-full outline-none focus-visible:focus-ring"
              >
                <span
                  className={cn(
                    "block h-2 rounded-full transition-[width]",
                    index === current
                      ? "w-5 bg-foreground"
                      : "w-2 bg-border-badge"
                  )}
                />
              </button>
            ))}
          </div>
          <CarouselNext
            size="icon"
            tabIndex={-1}
            className="static inset-auto my-0 shrink-0 bg-transparent inset-ring-border-raised"
          />
        </div>
      </Carousel>
    </div>
  );
};

const meta = {
  title: "Components/Carousel",
  component: Carousel,
} satisfies Meta<typeof Carousel>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Screenshots: Story = { render: () => <ScreenshotCarousel /> };

export const NextSlide: Story = {
  ...Screenshots,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Next slide" }));
    await expect(
      canvas.getByRole("button", { name: "Go to slide 2" })
    ).toHaveAttribute("aria-current", "true");
  },
};
