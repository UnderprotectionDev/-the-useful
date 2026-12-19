import { Command as CommandPrimitive } from "cmdk";
import { SearchIcon, CheckIcon } from "lucide-react";
import * as React from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { InputGroup, InputGroupAddon } from "@/components/ui/input-group";
import { cn } from "@/lib/utils";

const Command = ({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive>) => (
  <CommandPrimitive
    data-slot="command"
    className={cn(
      "flex size-full flex-col overflow-hidden rounded-lg! bg-popover text-popover-foreground",
      className
    )}
    {...props}
  />
);

const CommandDialog = ({
  title = "Command Palette",
  description = "Search for a command to run...",
  children,
  className,
  showCloseButton = false,
  ...props
}: Omit<React.ComponentProps<typeof Dialog>, "children"> & {
  title?: string;
  description?: string;
  className?: string;
  showCloseButton?: boolean;
  children: React.ReactNode;
}) => (
  <Dialog {...props}>
    <DialogHeader className="sr-only">
      <DialogTitle>{title}</DialogTitle>
      <DialogDescription>{description}</DialogDescription>
    </DialogHeader>
    <DialogContent
      className={cn(
        "top-1/3 translate-y-0 overflow-hidden rounded-lg! p-0 shadow-menu",
        className
      )}
      showCloseButton={showCloseButton}
    >
      {children}
    </DialogContent>
  </Dialog>
);

const CommandInput = ({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Input> & {
  variant?: "default" | "palette";
}) => (
  <div
    data-slot="command-input-wrapper"
    className={variant === "palette" ? "px-3 pt-2" : "p-1.5 pb-0"}
  >
    <InputGroup
      className={cn(
        "rounded-sm! border-input bg-background",
        variant === "palette"
          ? "h-10! gap-2 px-3 [--focus-ring-gap:var(--popover)] has-[:focus-visible]:focus-ring-gap *:data-[slot=input-group-addon]:order-first *:data-[slot=input-group-addon]:px-0!"
          : "h-8! shadow-none! has-[[data-slot=command-input]:focus-visible]:border-border-strong has-[[data-slot=command-input]:focus-visible]:focus-ring *:data-[slot=input-group-addon]:pl-2!"
      )}
    >
      <CommandPrimitive.Input
        data-slot="command-input"
        className={cn(
          "w-full text-sm outline-hidden disabled:cursor-not-allowed disabled:opacity-disabled",
          variant === "palette" &&
            "p-0 text-body caret-primary placeholder:text-subtle-foreground disabled:opacity-100",
          className
        )}
        {...props}
      />
      <InputGroupAddon>
        <SearchIcon
          aria-hidden="true"
          className={cn(
            "size-4 shrink-0",
            variant === "default" && "opacity-50"
          )}
        />
      </InputGroupAddon>
    </InputGroup>
  </div>
);

const CommandList = ({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.List>) => (
  <CommandPrimitive.List
    data-slot="command-list"
    className={cn(
      "no-scrollbar max-h-72 scroll-py-1.5 overflow-x-hidden overflow-y-auto p-1.5 outline-none",
      className
    )}
    {...props}
  />
);

const CommandEmpty = ({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Empty>) => (
  <CommandPrimitive.Empty
    data-slot="command-empty"
    className={cn(
      "py-6 text-center text-label text-muted-foreground",
      className
    )}
    {...props}
  />
);

const CommandGroup = ({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Group>) => (
  <CommandPrimitive.Group
    data-slot="command-group"
    className={cn(
      "overflow-hidden text-foreground **:[[cmdk-group-heading]]:px-3 **:[[cmdk-group-heading]]:pt-1.5 **:[[cmdk-group-heading]]:pb-1 **:[[cmdk-group-heading]]:text-caption **:[[cmdk-group-heading]]:text-subtle-foreground",
      className
    )}
    {...props}
  />
);

const CommandSeparator = ({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Separator>) => (
  <CommandPrimitive.Separator
    data-slot="command-separator"
    className={cn("-mx-1.5 my-1 h-px bg-border-raised", className)}
    {...props}
  />
);

const CommandItem = ({
  className,
  children,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Item>) => (
  <CommandPrimitive.Item
    data-slot="command-item"
    className={cn(
      "group/command-item relative flex min-h-8 cursor-default items-center gap-2 rounded-sm px-3 text-label outline-hidden select-none in-data-[slot=dialog-content]:rounded-sm! data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-disabled data-[selected=true]:bg-highlight data-[selected=true]:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 data-[selected=true]:**:[.text-subtle-foreground]:text-muted-foreground data-[selected=true]:*:[svg]:text-foreground [&>svg]:w-4",
      className
    )}
    {...props}
  >
    {children}
    <CheckIcon className="ml-auto opacity-0 group-has-data-[slot=command-shortcut]/command-item:hidden group-data-[checked=true]/command-item:opacity-100" />
  </CommandPrimitive.Item>
);

const CommandShortcut = ({
  className,
  ...props
}: React.ComponentProps<"span">) => (
  <span
    data-slot="command-shortcut"
    className={cn(
      "ml-auto font-mono text-mono-sm text-subtle-foreground group-data-[selected=true]/command-item:text-muted-foreground",
      className
    )}
    {...props}
  />
);

export {
  Command,
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandShortcut,
  CommandSeparator,
};
