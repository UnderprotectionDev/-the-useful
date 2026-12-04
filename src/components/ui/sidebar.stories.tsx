import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  ChevronRight,
  Code,
  Ellipsis,
  Lock,
  Inbox,
  LayoutGrid,
  RotateCw,
  Search,
  Workflow,
  Shapes,
  FileText,
  Trash2,
  Plus,
} from "lucide-react";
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

import { Avatar, AvatarFallback } from "./avatar";
import { Input } from "./input";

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
                    className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-xs text-foreground opacity-0 transition-opacity outline-none group-focus-within/menu-sub-item:opacity-100 group-hover/menu-sub-item:opacity-100 hover:bg-highlight focus-visible:focus-ring"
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

const spaces = [
  { label: "Design", total: 64, ink: "bg-space-orchid", Icon: Shapes },
  { label: "Engineering", total: 91, ink: "bg-space-cornflower", Icon: Code },
  { label: "Product", total: 38, ink: "bg-space-yellow", Icon: FileText },
  { label: "AI & Workflows", total: 55, ink: "bg-space-mint", Icon: Workflow },
];
const nav = [
  { label: "Inbox", total: 3, Icon: Inbox },
  { label: "All Items", total: 248, Icon: LayoutGrid },
  { label: "Needs reverification", total: 31, Icon: RotateCw },
];

const NavigationSidebar = ({ rail = false }: { rail?: boolean }) => {
  const [active, setActive] = useState("AI & Workflows");
  return (
    <DemoProvider open={!rail}>
      <Sidebar
        collapsible="none"
        aria-label={rail ? "Sidebar rail example" : "Expanded sidebar example"}
        className={cn(
          "h-[640px] rounded-lg border border-divider p-3",
          rail ? "w-14 items-center" : "w-(--container-sidebar)"
        )}
      >
        <div className="mb-3 flex items-center gap-2 px-1">
          <span className="grid size-6 shrink-0 place-items-center rounded-sm bg-foreground text-caption font-bold text-background">
            UP
          </span>
          {!rail && (
            <span className="text-label font-semibold text-foreground">
              The Useful Parts
            </span>
          )}
        </div>
        {rail ? (
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                className="justify-center"
                tooltip="Search Items"
                aria-label="Search Items"
              >
                <Search />
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        ) : (
          <Input
            className="mb-2"
            aria-label="Search Items"
            placeholder="Search Items"
          />
        )}
        <SidebarMenu>
          {nav.map(({ label, total, Icon }) => (
            <SidebarMenuItem key={label}>
              <SidebarMenuButton
                isActive={active === label}
                aria-current={active === label ? "page" : undefined}
                onClick={() => {
                  setActive(label);
                }}
                tooltip={rail ? label : undefined}
                aria-label={rail ? label : undefined}
                className={cn(row, rail && "justify-center")}
              >
                <Icon />
                {!rail && (
                  <>
                    <span className="flex-1 truncate">{label}</span>
                    <span
                      className={cn(
                        count,
                        label === "Needs reverification" && "text-warning"
                      )}
                    >
                      {total}
                    </span>
                  </>
                )}
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
        <div
          className={cn(
            "mt-4",
            !rail &&
              "flex items-center justify-between px-2 py-1 text-caption text-subtle-foreground"
          )}
        >
          {!rail && (
            <>
              <span>SPACES</span>
              <Plus className="size-3.5" />
            </>
          )}
        </div>
        <SidebarMenu>
          {spaces.map(({ label, total, ink, Icon }) => (
            <SidebarMenuItem key={label}>
              <SidebarMenuButton
                isActive={active === label}
                aria-current={active === label ? "page" : undefined}
                onClick={() => {
                  setActive(label);
                }}
                tooltip={rail ? label : undefined}
                aria-label={rail ? label : undefined}
                className={cn(row, rail && "justify-center")}
              >
                {rail && <SpaceChip ink={ink} icon={<Icon />} />}
                {!rail && active === label && (
                  <span
                    className={cn(
                      "flex max-w-full items-center gap-2 rounded-full px-2.5 py-0.5 text-label font-semibold text-space-foreground",
                      ink
                    )}
                  >
                    {label}
                    <span className="font-mono text-mono-sm">{total}</span>
                  </span>
                )}
                {!rail && active !== label && (
                  <>
                    <span
                      className={cn("size-2.5 shrink-0 rounded-[2px]", ink)}
                    />
                    <span className="flex-1 truncate">{label}</span>
                    <span className={count}>{total}</span>
                  </>
                )}
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
          <SidebarMenuItem>
            <SidebarMenuButton
              className={cn(row, rail && "justify-center")}
              isActive={active === "Trash"}
              onClick={() => {
                setActive("Trash");
              }}
              aria-label={rail ? "Trash" : undefined}
              tooltip={rail ? "Trash" : undefined}
            >
              <Trash2 />
              {!rail && "Trash"}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <div className="mt-auto">
          {rail ? (
            <Avatar size="sm">
              <AvatarFallback>cx</AvatarFallback>
            </Avatar>
          ) : (
            <div className="flex flex-col gap-2 rounded-md border bg-card p-2">
              <div className="flex items-center justify-between text-caption text-subtle-foreground">
                <span>AGENTS</span>
                <span className="font-mono">2 connected</span>
              </div>
              <div className="flex items-center gap-2">
                <Avatar size="sm">
                  <AvatarFallback>cx</AvatarFallback>
                </Avatar>
                <span className="grow text-label">Codex</span>
                <span className={count}>
                  <span className="text-warning">2</span> unreviewed
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Avatar size="sm">
                  <AvatarFallback>cc</AvatarFallback>
                </Avatar>
                <span className="grow text-label">Claude Code</span>
                <span className={count}>idle</span>
              </div>
            </div>
          )}
        </div>
      </Sidebar>
    </DemoProvider>
  );
};
export const Expanded: Story = { render: () => <NavigationSidebar /> };
export const Rail: Story = { render: () => <NavigationSidebar rail /> };
