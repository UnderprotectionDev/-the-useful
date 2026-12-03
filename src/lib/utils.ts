import { clsx } from "clsx";
import type { ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: [
        "caption",
        "mono-sm",
        "label",
        "body-sm",
        "mono",
        "body",
        "title",
        "h2",
        "h1",
        "display",
      ],
      shadow: ["popover", "menu"],
    },
  },
});

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));
