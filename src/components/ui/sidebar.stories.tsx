import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChevronRight, Code, Ellipsis, Lock } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Sidebar,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

const row = "h-8 gap-2.5 px-2 text-label";

const count = "font-mono text-mono-sm text-subtle-foreground";

const SpaceChip = ({
  ink,
  icon,
  className,
}: {
  ink: string;
  icon?: ReactNode;
  className?: string;
}) => (
  <span
    aria-hidden="true"
    className={cn(
      "flex size-[18px] shrink-0 items-center justify-center rounded-[5px] text-space-foreground [&_svg]:size-3! [&_svg]:stroke-[2.4]",
      ink,
      className
    )}
  >
    {icon}
  </span>
);

const DemoProvider = ({
  open,
  children,
}: {
  open: boolean;
  children: ReactNode;
}) => (
  <SidebarProvider open={open} className="min-h-0 w-auto shrink-0">
    {children}
  </SidebarProvider>
);

const subButton =
  "h-7 w-full translate-x-0 gap-2 px-2 text-left text-label data-active:font-semibold";

const MenuSidebar = () => {
  const [active, setActive] = useState("data-server");
  return (
    <DemoProvider open>
      <Sidebar
        collapsible="none"
        aria-label="Sidebar menu example"
        className="h-auto w-70 max-w-full rounded-md border border-divider p-3"
      >
        <SidebarMenu className="gap-0.5">
          <Collapsible defaultOpen render={<SidebarMenuItem />}>
            <SidebarMenuButton render={<CollapsibleTrigger />} className={row}>
              <ChevronRight
                aria-hidden="true"
                className="size-3.5! text-subtle-foreground transition-transform duration-(--duration-fast) in-data-panel-open:rotate-90"
              />
              <SpaceChip ink="bg-space-cornflower" icon={<Code />} />
              <span className="flex-1 truncate">Engineering</span>
              <span className={count}>91</span>
            </SidebarMenuButton>
            <CollapsibleContent>
              <SidebarMenuSub className="mx-0 ml-[29px] translate-x-0 gap-0.5 border-divider py-0.5 pr-0 pl-3">
                <SidebarMenuSubItem>
                  <SidebarMenuSubButton
                    // oxlint-disable-next-line jsx-a11y/control-has-associated-label -- useRender merges the visible children into this button.
                    render={<button type="button" />}
                    isActive={active === "data-server"}
                    aria-current={active === "data-server" ? "page" : undefined}
                    onClick={() => {
                      setActive("data-server");
                    }}
                    className={subButton}
                  >
                    <span className="flex-1 truncate">Data & Server</span>
                    <Badge className="h-[18px] gap-1 px-1.5 font-mono text-caption leading-3 font-normal">
                      <span
                        aria-hidden="true"
                        className="size-[5px] rounded-full bg-warning"
                      />
                      1 new
                    </Badge>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
                <SidebarMenuSubItem>
                  <SidebarMenuSubButton
                    // oxlint-disable-next-line jsx-a11y/control-has-associated-label -- useRender merges the visible children into this button.
                    render={<button type="button" />}
                    isActive={active === "ui"}
                    aria-current={active === "ui" ? "page" : undefined}
                    onClick={() => {
                      setActive("ui");
                    }}
                    className={cn(subButton, "pr-8")}
                  >
                    <span className="flex-1 truncate">UI</span>
                  </SidebarMenuSubButton>
                  <button
                    type="button"
                    aria-label="More actions for UI"
                    className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-xs text-foreground opacity-0 transition-opacity outline-none group-focus-within/menu-sub-item:opacity-100 group-hover/menu-sub-item:opacity-100 hover:bg-selection focus-visible:focus-ring"
                  >
                    <Ellipsis aria-hidden="true" className="size-3.5" />
                  </button>
                </SidebarMenuSubItem>
                <SidebarMenuSubItem>
                  <SidebarMenuSubButton
                    // oxlint-disable-next-line jsx-a11y/control-has-associated-label -- useRender merges the visible children into this button.
                    render={<button type="button" />}
                    isActive={active === "react"}
                    aria-current={active === "react" ? "page" : undefined}
                    onClick={() => {
                      setActive("react");
                    }}
                    className={subButton}
                  >
                    <span className="flex-1 truncate">React</span>
                    <span className={count}>27</span>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
                <SidebarMenuSubItem>
                  <SidebarMenuSubButton
                    // oxlint-disable-next-line jsx-a11y/control-has-associated-label -- useRender merges the visible children into this button.
                    render={<button type="button" disabled />}
                    aria-disabled="true"
                    className={subButton}
                  >
                    <span className="flex-1 truncate">Archive</span>
                    <Lock aria-hidden="true" className="size-3!" />
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              </SidebarMenuSub>
            </CollapsibleContent>
          </Collapsible>
          <Collapsible render={<SidebarMenuItem />}>
            <SidebarMenuButton render={<CollapsibleTrigger />} className={row}>
              <ChevronRight
                aria-hidden="true"
                className="size-3.5! text-subtle-foreground transition-transform duration-(--duration-fast) in-data-panel-open:rotate-90"
              />
              <SpaceChip ink="bg-space-orchid" />
              <span className="flex-1 truncate">Design</span>
              <span className={count}>64</span>
            </SidebarMenuButton>
            <CollapsibleContent>
              <SidebarMenuSub className="mx-0 ml-[29px] translate-x-0 gap-0.5 border-divider py-0.5 pr-0 pl-3">
                <SidebarMenuSubItem>
                  <SidebarMenuSubButton
                    // oxlint-disable-next-line jsx-a11y/control-has-associated-label -- useRender merges the visible children into this button.
                    render={<button type="button" />}
                    isActive={active === "navigation"}
                    aria-current={active === "navigation" ? "page" : undefined}
                    onClick={() => {
                      setActive("navigation");
                    }}
                    className={subButton}
                  >
                    <span className="flex-1 truncate">Navigation</span>
                    <span className={count}>12</span>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              </SidebarMenuSub>
            </CollapsibleContent>
          </Collapsible>
        </SidebarMenu>
      </Sidebar>
    </DemoProvider>
  );
};

const meta = {
  title: "Components/Sidebar",
  component: Sidebar,
  argTypes: {
    side: {
      description: "Edge the sidebar attaches to.",
      control: false,
      table: {
        type: { summary: '"left" | "right"' },
        defaultValue: { summary: '"left"' },
      },
    },
    variant: {
      description: "Frame style.",
      control: false,
      table: {
        type: { summary: '"sidebar" | "floating" | "inset"' },
        defaultValue: { summary: '"sidebar"' },
      },
    },
    collapsible: {
      description: "Collapsed behaviour.",
      control: false,
      table: {
        type: { summary: '"offcanvas" | "icon" | "none"' },
        defaultValue: { summary: '"offcanvas"' },
      },
    },
  },
} satisfies Meta<typeof Sidebar>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Tree: Story = { render: () => <MenuSidebar /> };
