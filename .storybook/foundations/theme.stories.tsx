import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Check,
  Info,
  TriangleAlert,
  XCircle,
  Inbox,
  Library,
  Search,
  Copy,
  Download,
  Trash2,
  Plus,
  Folder,
  FileCode,
  Image,
  Terminal,
  GitBranch,
  Clock,
  Eye,
  Link,
} from "lucide-react";
import type { CSSProperties } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";

const colorGroups = [
  {
    name: "Surfaces",
    roles: [
      "sidebar",
      "background",
      "card",
      "accent",
      "popover",
      "selection",
      "secondary",
      "highlight",
      "pressed",
      "muted",
      "code",
    ],
  },
  {
    name: "Text and edges",
    roles: [
      "foreground",
      "sidebar-foreground",
      "muted-foreground",
      "subtle-foreground",
      "card-foreground",
      "popover-foreground",
      "secondary-foreground",
      "accent-foreground",
      "text-selection",
      "divider",
      "border",
      "border-raised",
      "border-badge",
      "input",
      "border-strong",
      "ring",
      "focus-ring",
      "scrim",
    ],
  },
  {
    name: "Action and status inks",
    roles: [
      "primary",
      "primary-foreground",
      "primary-hover",
      "primary-pressed",
      "link",
      "destructive",
      "destructive-foreground",
      "destructive-hover",
      "destructive-pressed",
      "destructive-border",
      "destructive-ghost-hover",
      "destructive-ghost-pressed",
      "warning",
      "warning-foreground",
      "success",
      "success-foreground",
      "info",
    ],
  },
  {
    name: "Space inks",
    roles: [
      "space-orchid",
      "space-cornflower",
      "space-yellow",
      "space-mint",
      "space-moss",
      "space-apricot",
      "space-sky",
      "space-periwinkle",
      "space-rose",
      "space-seafoam",
      "space-azure",
      "space-iris",
      "space-peony",
      "space-teal",
      "space-tangerine",
      "space-foreground",
    ],
  },
  {
    name: "Charts",
    roles: ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5"],
  },
  {
    name: "Code and diff",
    roles: [
      "code-foreground",
      "code-line-number",
      "syntax-comment",
      "syntax-keyword",
      "syntax-string",
      "syntax-function",
      "syntax-literal",
      "diff-added",
      "diff-removed",
    ],
  },
  {
    name: "Sidebar aliases",
    roles: [
      "sidebar-primary",
      "sidebar-primary-foreground",
      "sidebar-accent",
      "sidebar-accent-foreground",
      "sidebar-border",
      "sidebar-ring",
    ],
  },
];

const ColorSwatch = ({ role }: { role: string }) => {
  const style: CSSProperties & Record<"--swatch", string> = {
    "--swatch": `var(--${role})`,
  };
  return <div className="h-12 rounded-md border bg-(--swatch)" style={style} />;
};

const ColorRoles = () => (
  <div className="flex flex-col gap-8">
    <h1 className="text-h1 font-bold">Color roles</h1>
    {colorGroups.map(({ name, roles }) => (
      <section key={name} className="flex flex-col gap-3">
        <h2 className="border-b border-divider pb-2 text-title font-semibold">
          {name}
        </h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-5">
          {roles.map((role) => (
            <div key={role} className="min-w-0">
              <ColorSwatch role={role} />
              <p className="mt-1 font-mono text-caption wrap-anywhere">
                --{role}
              </p>
              <p className="font-mono text-caption text-muted-foreground">
                {getComputedStyle(document.documentElement)
                  .getPropertyValue(`--${role}`)
                  .trim()}
              </p>
            </div>
          ))}
        </div>
      </section>
    ))}
    <section className="flex flex-col gap-3">
      <h2 className="text-title font-semibold">Surface contrast</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Page", surface: "bg-background" },
          { label: "Card", surface: "bg-card" },
          { label: "Popover", surface: "bg-popover" },
          { label: "Selected row", surface: "bg-selection" },
        ].map(({ label, surface }) => (
          <div
            key={label}
            className={`flex flex-col gap-1 rounded-md border p-4 ${surface}`}
          >
            <p className="text-label font-semibold">{label}</p>
            <p className="text-body-sm text-muted-foreground">
              Secondary metadata
            </p>
            <p className="font-mono text-mono-sm text-subtle-foreground">
              1,284 items
            </p>
            <a
              href="#source"
              className="w-fit text-label text-link underline underline-offset-3"
            >
              Open source
            </a>
          </div>
        ))}
      </div>
    </section>
    <div className="flex flex-wrap gap-4">
      <span className="flex items-center gap-2">
        <Check className="text-success" />
        Verified
      </span>
      <span className="flex items-center gap-2">
        <TriangleAlert className="text-warning" />
        Needs reverification
      </span>
      <span className="flex items-center gap-2">
        <XCircle className="text-destructive" />
        Failed
      </span>
      <span className="flex items-center gap-2">
        <Info className="text-info" />
        Information
      </span>
    </div>
  </div>
);

const meta = { title: "Foundations/Theme" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Colors: Story = { render: () => <ColorRoles /> };
const typeScale = [
  {
    label: "display · 52/56 · 800",
    text: "Keep the useful parts",
    style: "text-display font-heavy",
  },
  {
    label: "h1 · 32/40 · 700",
    text: "Engineering",
    style: "text-h1 font-bold",
  },
  {
    label: "h2 · 28/34 · 700",
    text: "Recently saved",
    style: "text-h2 font-bold",
  },
  {
    label: "title · 17/22 · 600",
    text: "Move 3 items to Product",
    style: "text-title font-semibold",
  },
  {
    label: "body · 15/22 · 400",
    text: "Paste a link, a snippet or an image. It lands in Inbox until you file it.",
    style: "text-body font-normal",
  },
  {
    label: "body-sm · 13/19 · 400",
    text: "Saved from github.com · edited 2 hours ago by the agent",
    style: "text-body-sm text-muted-foreground",
  },
  {
    label: "label · 13/18 · 500",
    text: "Save to Library",
    style: "text-label font-medium",
  },
  {
    label: "caption · 11/14 · 500",
    text: "SPACES · PINNED",
    style: "text-caption font-medium text-subtle-foreground",
  },
  {
    label: "mono · 13/21 · 400",
    text: "const item = await getItem(id);",
    style: "font-mono text-mono",
  },
  {
    label: "mono-sm · 11/14 · 400",
    text: "#FF48B0 · 1,284 items · 12:04 · v1.4",
    style: "font-mono text-mono-sm text-muted-foreground",
  },
];

export const Typography: Story = {
  render: () => (
    <div className="flex max-w-reading flex-col gap-6 wrap-anywhere">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-md border bg-card p-5">
          <p className="font-mono text-mono-sm text-subtle-foreground">
            MONO 0 · proportional
          </p>
          <p className="font-sans text-h2 font-bold">Retry with backoff</p>
        </div>
        <div className="rounded-md border bg-code p-5">
          <p className="font-mono text-mono-sm text-subtle-foreground">
            MONO 1 · fixed pitch
          </p>
          <p className="font-mono text-h2 font-bold">retryWithBackoff</p>
        </div>
      </div>
      <section aria-label="Type scale" className="divide-y divide-divider">
        {typeScale.map(({ label, text, style }) => (
          <div
            key={label}
            className="grid items-center gap-2 py-3 sm:grid-cols-[180px_1fr]"
          >
            <span className="font-mono text-mono-sm text-subtle-foreground">
              {label}
            </span>
            <p className={style}>{text}</p>
          </div>
        ))}
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-title font-semibold">English + Türkçe</h2>
        <p>
          Connection lost · <span lang="tr">Bağlantı kesildi</span> · 日本語
        </p>
        <p className="font-mono text-mono">
          https://example.com/engineering/navigation/breadcrumb.test.tsx
        </p>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-title font-semibold">Data formatting</h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-label">
          {[
            ["Count", "1,284"],
            ["Date", "Dec 4, 2026"],
            ["Timestamp (UTC)", "Dec 4, 2026, 9:42 AM"],
            ["Relative time", "2 hours ago"],
            ["File size", "2.4 KiB"],
            ["Missing value", "—"],
          ].map(([label, value]) => (
            <div key={label} className="contents">
              <dt>{label}</dt>
              <dd className="font-mono text-mono-sm text-muted-foreground">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  ),
};
export const Spacing: Story = {
  render: () => (
    <div className="flex flex-col gap-6">
      <h1 className="text-h1 font-bold">Spacing, density and shape</h1>
      <div className="flex flex-wrap items-end gap-4">
        {[
          "w-0.5",
          "w-1",
          "w-1.5",
          "w-2",
          "w-2.5",
          "w-3",
          "w-4",
          "w-5",
          "w-6",
          "w-8",
          "w-12",
          "w-16",
        ].map((size) => (
          <div key={size}>
            <div className={`h-8 bg-muted-foreground ${size}`} />
            <p className="font-mono text-caption">
              {Number(size.slice(2)) * 4}px
            </p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Button size="sm" variant="outline">
          Small
        </Button>
        <Button variant="outline">Default</Button>
        <Button size="lg">Save Item</Button>
      </div>
      <div className="flex flex-wrap gap-3">
        {[
          "rounded-xs",
          "rounded-sm",
          "rounded-md",
          "rounded-lg",
          "rounded-xl",
          "rounded-full",
        ].map((radius) => (
          <div
            key={radius}
            className={`grid size-20 place-items-center border bg-card text-caption ${radius}`}
          >
            {radius}
          </div>
        ))}
      </div>
      <section className="flex max-w-reading flex-col gap-3">
        <h2 className="text-title font-semibold">Row heights</h2>
        <div className="flex h-(--container-row-sidebar) items-center justify-between rounded-sm bg-selection px-3 text-label">
          <span>Engineering</span>
          <span className="font-mono text-mono-sm">284</span>
        </div>
        <div className="flex h-(--container-row-property) items-center justify-between rounded-sm border bg-card px-3 text-label">
          <span>Source</span>
          <span className="font-mono text-mono-sm">github.com/vercel/ai</span>
        </div>
        <div className="flex h-(--container-row-table) items-center justify-between rounded-sm border bg-card px-3 text-label">
          <span>retry-with-backoff.ts</span>
          <span className="font-mono text-mono-sm">2.4 KiB</span>
        </div>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-title font-semibold">Elevation</h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="grid h-24 place-items-center rounded-md border bg-background text-label">
            Page
          </div>
          <div className="grid h-24 place-items-center rounded-md border bg-card text-label">
            Card
          </div>
          <div className="grid h-24 place-items-center rounded-md bg-popover text-label shadow-popover">
            Popover
          </div>
          <div className="grid h-24 place-items-center rounded-md bg-popover text-label shadow-menu">
            Menu / toast
          </div>
        </div>
      </section>
    </div>
  ),
};
export const Motion: Story = {
  render: () => (
    <div className="flex flex-col gap-3">
      <h1 className="text-h1 font-bold">Icons and motion</h1>
      <p className="text-muted-foreground">
        Hover or press to see the live transition. Reduced motion is respected
        by the base stylesheet.
      </p>
      <Button className="w-fit">Save Item</Button>
      <div className="flex flex-wrap items-center gap-6">
        {[
          Inbox,
          Library,
          Search,
          Copy,
          Download,
          Trash2,
          Check,
          Plus,
          Folder,
          FileCode,
          Image,
          Terminal,
          GitBranch,
          Clock,
          Eye,
          Link,
        ].map((Icon) => (
          <Icon key={Icon.displayName} className="size-6" aria-hidden="true" />
        ))}
      </div>
      <p className="font-mono text-caption">
        --duration-fast:{" "}
        {getComputedStyle(document.documentElement).getPropertyValue(
          "--duration-fast"
        )}
      </p>
      <p className="font-mono text-caption">
        --duration-base:{" "}
        {getComputedStyle(document.documentElement).getPropertyValue(
          "--duration-base"
        )}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="icon-sm" aria-label="Copy">
          <Copy />
        </Button>
        <Button variant="outline" size="icon" aria-label="Download">
          <Download />
        </Button>
        <Button variant="outline" disabled>
          <Download /> Export
        </Button>
      </div>
    </div>
  ),
};
export const Interaction: Story = {
  render: () => (
    <div className="flex max-w-sm flex-col gap-4">
      <h1 className="text-h1 font-bold">Interaction</h1>
      <p className="text-muted-foreground">
        Tab in reading order. Hover selection controls to see the neutral border
        and soft halo.
      </p>
      <Input aria-label="Source URL" placeholder="Source URL" />
      <label className="flex items-center gap-2">
        <Checkbox /> Include related Items
      </label>
      <div className="flex items-center gap-2">
        <Button variant="outline">Cancel</Button>
        <Button>Save</Button>
      </div>
    </div>
  ),
};

export const ContentTypography: Story = {
  render: () => (
    <article className="flex max-w-reading flex-col gap-4 rounded-md border bg-card p-5">
      <h1 className="text-h1 font-bold">Keep the useful parts</h1>
      <h2 className="text-h2 font-bold">Engineering / Auth patterns</h2>
      <h3 className="text-title font-semibold">
        Optimistic updates with TanStack Query
      </h3>
      <h4 className="text-label font-semibold">Why this is a Rule</h4>
      <p className="text-title text-muted-foreground">
        Save a pattern once, then let every agent reuse it with the reasoning
        attached.
      </p>
      <p className="text-body">
        Roll the cache back when the mutation fails, and invalidate only the
        list query on success. Use <code>onMutate</code> to snapshot the
        previous state.
      </p>
      <blockquote className="text-body text-muted-foreground italic">
        Never log raw prompts or payloads. Log the operation, its duration and
        an id.
      </blockquote>
      <ul className="list-disc space-y-1 pl-5 text-body">
        <li>Snapshot the previous cache</li>
        <li>Write the optimistic row</li>
        <li>
          Roll back in <code>onError</code>
        </li>
      </ul>
      <p className="text-body-sm text-muted-foreground">
        Saved by Codex from a chat on <span className="font-mono">Nov 30</span>{" "}
        · Raw until you review it.
      </p>
    </article>
  ),
};
