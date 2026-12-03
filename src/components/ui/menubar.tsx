"use client";

import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { Menubar as MenubarPrimitive } from "@base-ui/react/menubar";
import { CheckIcon } from "lucide-react";
import * as React from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const Menubar = ({ className, ...props }: MenubarPrimitive.Props) => (
  <MenubarPrimitive
    data-slot="menubar"
    className={cn(
      "flex h-8 items-center gap-0.5 rounded-md border p-[3px]",
      className
    )}
    {...props}
  />
);

const MenubarMenu = ({
  ...props
}: React.ComponentProps<typeof DropdownMenu>) => (
  <DropdownMenu data-slot="menubar-menu" {...props} />
);

const MenubarGroup = ({
  ...props
}: React.ComponentProps<typeof DropdownMenuGroup>) => (
  <DropdownMenuGroup data-slot="menubar-group" {...props} />
);

const MenubarPortal = ({
  ...props
}: React.ComponentProps<typeof DropdownMenuPortal>) => (
  <DropdownMenuPortal data-slot="menubar-portal" {...props} />
);

const MenubarTrigger = ({
  className,
  ...props
}: React.ComponentProps<typeof DropdownMenuTrigger>) => (
  <DropdownMenuTrigger
    data-slot="menubar-trigger"
    className={cn(
      "flex items-center rounded-sm px-2.5 py-1 text-label text-foreground outline-hidden select-none hover:bg-accent focus-visible:focus-ring aria-expanded:bg-selection",
      className
    )}
    {...props}
  />
);

const MenubarContent = ({
  className,
  align = "start",
  alignOffset = -4,
  sideOffset = 8,
  ...props
}: React.ComponentProps<typeof DropdownMenuContent>) => (
  <DropdownMenuContent
    data-slot="menubar-content"
    align={align}
    alignOffset={alignOffset}
    sideOffset={sideOffset}
    className={cn(
      "data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 min-w-36 rounded-md bg-popover p-1.5 text-popover-foreground shadow-menu duration-(--duration-fast)",
      className
    )}
    {...props}
  />
);

const MenubarItem = ({
  className,
  inset,
  variant = "default",
  ...props
}: React.ComponentProps<typeof DropdownMenuItem>) => (
  <DropdownMenuItem
    data-slot="menubar-item"
    data-inset={inset}
    data-variant={variant}
    className={cn(
      "group/menubar-item min-h-8 gap-2 rounded-sm px-3 text-label focus:bg-highlight focus:text-accent-foreground data-disabled:opacity-disabled data-inset:pl-7 data-[variant=destructive]:text-foreground data-[variant=destructive]:focus:bg-destructive-ghost-hover data-[variant=destructive]:focus:text-foreground [&_svg:not([class*='size-'])]:size-4 focus:**:[.text-subtle-foreground]:text-muted-foreground data-[variant=destructive]:*:[svg]:text-destructive!",
      className
    )}
    {...props}
  />
);

const MenubarCheckboxItem = ({
  className,
  children,
  checked,
  inset,
  ...props
}: MenuPrimitive.CheckboxItem.Props & {
  inset?: boolean;
}) => (
  <MenuPrimitive.CheckboxItem
    data-slot="menubar-checkbox-item"
    data-inset={inset}
    className={cn(
      "relative flex min-h-8 cursor-default items-center gap-2 rounded-sm pr-3 pl-7 text-label outline-hidden select-none focus:bg-highlight focus:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-disabled data-inset:pl-7 [&_svg]:pointer-events-none [&_svg]:shrink-0 focus:**:[.text-subtle-foreground]:text-muted-foreground",
      className
    )}
    checked={checked}
    {...props}
  >
    <span className="pointer-events-none absolute left-1.5 flex size-4 items-center justify-center [&_svg:not([class*='size-'])]:size-4">
      <MenuPrimitive.CheckboxItemIndicator>
        <CheckIcon />
      </MenuPrimitive.CheckboxItemIndicator>
    </span>
    {children}
  </MenuPrimitive.CheckboxItem>
);

const MenubarRadioGroup = ({
  ...props
}: React.ComponentProps<typeof DropdownMenuRadioGroup>) => (
  <DropdownMenuRadioGroup data-slot="menubar-radio-group" {...props} />
);

const MenubarRadioItem = ({
  className,
  children,
  inset,
  ...props
}: MenuPrimitive.RadioItem.Props & {
  inset?: boolean;
}) => (
  <MenuPrimitive.RadioItem
    data-slot="menubar-radio-item"
    data-inset={inset}
    className={cn(
      "relative flex min-h-8 cursor-default items-center gap-2 rounded-sm pr-3 pl-7 text-label outline-hidden select-none focus:bg-highlight focus:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-disabled data-inset:pl-7 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 focus:**:[.text-subtle-foreground]:text-muted-foreground",
      className
    )}
    {...props}
  >
    <span className="pointer-events-none absolute left-1.5 flex size-4 items-center justify-center [&_svg:not([class*='size-'])]:size-4">
      <MenuPrimitive.RadioItemIndicator>
        <CheckIcon />
      </MenuPrimitive.RadioItemIndicator>
    </span>
    {children}
  </MenuPrimitive.RadioItem>
);

const MenubarLabel = ({
  className,
  inset,
  ...props
}: React.ComponentProps<typeof DropdownMenuLabel> & {
  inset?: boolean;
}) => (
  <DropdownMenuLabel
    data-slot="menubar-label"
    data-inset={inset}
    className={cn(
      "px-3 pt-1.5 pb-1 text-caption text-subtle-foreground data-inset:pl-7",
      className
    )}
    {...props}
  />
);

const MenubarSeparator = ({
  className,
  ...props
}: React.ComponentProps<typeof DropdownMenuSeparator>) => (
  <DropdownMenuSeparator
    data-slot="menubar-separator"
    className={cn("-mx-1.5 my-1 h-px bg-border-raised", className)}
    {...props}
  />
);

const MenubarShortcut = ({
  className,
  ...props
}: React.ComponentProps<typeof DropdownMenuShortcut>) => (
  <DropdownMenuShortcut
    data-slot="menubar-shortcut"
    className={cn(
      "ml-auto font-mono text-mono-sm text-subtle-foreground group-focus/menubar-item:text-muted-foreground",
      className
    )}
    {...props}
  />
);

const MenubarSub = ({
  ...props
}: React.ComponentProps<typeof DropdownMenuSub>) => (
  <DropdownMenuSub data-slot="menubar-sub" {...props} />
);

const MenubarSubTrigger = ({
  className,
  inset,
  ...props
}: React.ComponentProps<typeof DropdownMenuSubTrigger> & {
  inset?: boolean;
}) => (
  <DropdownMenuSubTrigger
    data-slot="menubar-sub-trigger"
    data-inset={inset}
    className={cn(
      "min-h-8 gap-2 rounded-sm px-3 text-label focus:bg-highlight focus:text-accent-foreground data-inset:pl-7 data-open:bg-highlight data-open:text-accent-foreground [&_svg:not([class*='size-'])]:size-4",
      className
    )}
    {...props}
  />
);

const MenubarSubContent = ({
  className,
  ...props
}: React.ComponentProps<typeof DropdownMenuSubContent>) => (
  <DropdownMenuSubContent
    data-slot="menubar-sub-content"
    className={cn(
      "data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 min-w-32 rounded-md bg-popover p-1.5 text-popover-foreground shadow-menu duration-(--duration-fast)",
      className
    )}
    {...props}
  />
);

export {
  Menubar,
  MenubarPortal,
  MenubarMenu,
  MenubarTrigger,
  MenubarContent,
  MenubarGroup,
  MenubarSeparator,
  MenubarLabel,
  MenubarItem,
  MenubarShortcut,
  MenubarCheckboxItem,
  MenubarRadioGroup,
  MenubarRadioItem,
  MenubarSub,
  MenubarSubTrigger,
  MenubarSubContent,
};
