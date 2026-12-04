import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-sm text-label font-medium whitespace-nowrap transition-colors duration-(--duration-fast) ease-out outline-none select-none focus-visible:focus-ring disabled:pointer-events-none disabled:opacity-disabled disabled:aria-busy:opacity-100 aria-invalid:inset-ring-1 aria-invalid:inset-ring-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary font-semibold text-primary-foreground hover:bg-primary-hover active:bg-primary-pressed",
        outline:
          "bg-transparent inset-ring-1 inset-ring-input hover:bg-highlight active:bg-pressed aria-expanded:bg-pressed",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-highlight active:bg-pressed aria-expanded:bg-pressed",
        ghost: "hover:bg-highlight active:bg-pressed aria-expanded:bg-pressed",
        destructive:
          "text-foreground inset-ring-1 inset-ring-destructive-border hover:bg-destructive-ghost-hover hover:inset-ring-destructive active:bg-destructive-ghost-pressed active:inset-ring-destructive [&_svg]:text-destructive",
        link: "text-link underline underline-offset-3 hover:bg-highlight active:text-muted-foreground",
        "destructive-solid":
          "bg-destructive font-semibold text-destructive-foreground hover:bg-destructive-hover active:bg-destructive-pressed",
      },
      size: {
        default: "h-8 gap-2 px-3",
        xs: "h-6 gap-1 px-2 text-caption [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1.5 px-2.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-10 gap-2 px-4",
        icon: "size-8",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-7 [&_svg:not([class*='size-'])]:size-3.5",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

const Button = ({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) => (
  <ButtonPrimitive
    data-slot="button"
    className={cn(buttonVariants({ variant, size, className }))}
    {...props}
  />
);

export { Button, buttonVariants };
