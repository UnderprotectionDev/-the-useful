import type { Meta, StoryObj } from "@storybook/react-vite";
import { MoreHorizontal } from "lucide-react";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const Slash = () => (
  <BreadcrumbSeparator className="text-label text-border-badge">
    /
  </BreadcrumbSeparator>
);

const crumbLink = "text-label text-subtle-foreground rounded-xs";

const collapsedPath = ["Engineering", "Data & Server", "MCP"];

const CollapsedBreadcrumb = () => (
  <Breadcrumb aria-label="Collapsed Collection path">
    <BreadcrumbList className="items-start gap-2 text-label">
      <BreadcrumbItem>
        <BreadcrumbLink href="#collection-path" className={crumbLink}>
          Library
        </BreadcrumbLink>
      </BreadcrumbItem>
      <Slash />
      <BreadcrumbItem className="relative">
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Show 3 hidden Collections"
            className="flex h-5 w-7 items-center justify-center rounded-xs bg-accent outline-none hover:bg-selection focus-visible:focus-ring aria-expanded:bg-selection"
          >
            <MoreHorizontal className="size-[13px]" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent sideOffset={6} className="w-[200px]">
            {collapsedPath.map((name) => (
              <DropdownMenuItem key={name}>{name}</DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </BreadcrumbItem>
      <Slash />
      <BreadcrumbItem>
        <BreadcrumbLink href="#collection-path" className={crumbLink}>
          Tools
        </BreadcrumbLink>
      </BreadcrumbItem>
      <Slash />
      <BreadcrumbItem>
        <BreadcrumbPage className="font-mono text-mono leading-[18px] font-medium">
          search_items
        </BreadcrumbPage>
      </BreadcrumbItem>
    </BreadcrumbList>
  </Breadcrumb>
);

const meta = {
  title: "Components/Breadcrumb",
  component: Breadcrumb,
} satisfies Meta<typeof Breadcrumb>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Collapsed: Story = { render: () => <CollapsedBreadcrumb /> };
