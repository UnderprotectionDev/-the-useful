import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Check,
  Copy,
  FileText,
  Folder,
  Search,
  Trash2,
  TriangleAlert,
} from "lucide-react";

import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import {
  CodeBlock,
  CodeBlockHeader,
  CodeBlockTitle,
  CodeBlockContent,
  CodeBlockLine,
} from "@/components/ui/code-block";
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";

const meta = { title: "Patterns/Library" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Shell: Story = {
  render: () => (
    <div className="flex min-w-0 flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
        <h1 className="text-h1">Library</h1>
        <Button>Capture</Button>
      </header>
      <div className="grid gap-4 md:grid-cols-[240px_minmax(0,1fr)]">
        <nav
          aria-label="Library"
          className="flex flex-col gap-2 rounded-md bg-sidebar p-3"
        >
          <Input aria-label="Search Items" placeholder="Search Items" />
          <Button variant="ghost" className="justify-start">
            Inbox
          </Button>
          <Collapsible defaultOpen>
            <CollapsibleTrigger className="flex h-8 items-center gap-2">
              <Folder className="size-4 text-space-mint" />
              AI &amp; Workflows
            </CollapsibleTrigger>
            <CollapsibleContent className="flex flex-col gap-1 pl-4">
              <Button
                variant="ghost"
                aria-current="page"
                className="justify-start bg-selection"
              >
                Skills
              </Button>
              <Button variant="ghost" className="justify-start">
                Templates
              </Button>
            </CollapsibleContent>
          </Collapsible>
          <Button variant="ghost" className="justify-start">
            Needs reverification
          </Button>
          <div className="flex items-center gap-2">
            <Avatar>
              <AvatarFallback>cc</AvatarFallback>
            </Avatar>
            Claude Code
          </div>
        </nav>
        <section className="min-w-0">
          <h2 className="text-h2">AI &amp; Workflows / Skills</h2>
          <p className="text-muted-foreground">Reusable parts and guidance.</p>
          <Card className="mt-4">
            <CardHeader>
              <CardTitle>review-pr</CardTitle>
              <CardDescription>Reusable Part · Reviewed</CardDescription>
            </CardHeader>
            <CardContent>
              Review a pull request for intent, risk, and follow-up.
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  ),
};
export const ItemDetail: Story = {
  render: () => (
    <div className="flex max-w-reading flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-h1 wrap-anywhere">Accessible breadcrumb</h1>
        <Button>
          <Copy />
          Copy for agent
        </Button>
      </header>
      <div className="flex flex-wrap gap-2">
        <Badge>Reusable Part</Badge>
        <Badge>Reviewed</Badge>
        <Badge>
          <Check className="text-success" />
          Verified
        </Badge>
      </div>
      <CodeBlock>
        <CodeBlockHeader>
          <CodeBlockTitle>breadcrumb.test.tsx</CodeBlockTitle>
        </CodeBlockHeader>
        <CodeBlockContent>
          <CodeBlockLine>expect(breadcrumb).toBeVisible();</CodeBlockLine>
        </CodeBlockContent>
      </CodeBlock>
      <Separator />
      <h2 className="text-title">Properties</h2>
      <dl className="grid grid-cols-[auto_1fr] gap-3 text-label wrap-anywhere">
        <dt className="text-muted-foreground">Membership</dt>
        <dd>Engineering / UI / Navigation</dd>
        <dt className="text-muted-foreground">Derived from</dt>
        <dd>Accessibility guidelines</dd>
        <dt className="text-muted-foreground">Source</dt>
        <dd>
          <a className="text-link" href="https://example.com/breadcrumb">
            https://example.com/breadcrumb
          </a>
        </dd>
        <dt className="text-muted-foreground">Origin</dt>
        <dd>Owner</dd>
      </dl>
    </div>
  ),
};
export const InboxReview: Story = {
  render: () => (
    <div className="flex max-w-reading flex-col gap-4">
      <h1 className="text-h1">Inbox review</h1>
      <Card>
        <CardHeader>
          <CardTitle>MCP tool: search_items</CardTitle>
          <CardDescription>
            Proposed by Codex · Pending owner review
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p>Update the rate-limit caveat.</p>
          <div className="rounded-md bg-diff-removed px-3 py-2 text-destructive">
            − Previous limit
          </div>
          <div className="rounded-md bg-diff-added px-3 py-2 text-success">
            + Revised limit
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline">Reject</Button>
            <Button>Accept</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  ),
};
export const SearchResults: Story = {
  render: () => (
    <div className="flex max-w-reading flex-col gap-4">
      <h1 className="text-h1">Search</h1>
      <div className="flex gap-2">
        <Input aria-label="Search Library" defaultValue="breadcrumb" />
        <Button variant="outline" size="icon" aria-label="Search">
          <Search />
        </Button>
      </div>
      <p className="text-label text-muted-foreground">
        2 results · All Collections
      </p>
      <Card>
        <CardHeader>
          <CardTitle>Accessible breadcrumb</CardTitle>
          <CardDescription>Engineering / UI / Navigation</CardDescription>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Legacy menu approach</CardTitle>
          <CardDescription>Archived · History search</CardDescription>
        </CardHeader>
      </Card>
    </div>
  ),
};
export const States: Story = {
  render: () => (
    <div className="flex max-w-reading flex-col gap-4">
      <h1 className="text-h1">States</h1>
      <Alert variant="success">
        <Check />
        <AlertTitle>Inbox is clear</AlertTitle>
        <AlertDescription>All proposals have been reviewed.</AlertDescription>
      </Alert>
      <Alert variant="destructive">
        <TriangleAlert />
        <AlertTitle>Could not reach Codex</AlertTitle>
        <AlertDescription>Your changes are preserved.</AlertDescription>
      </Alert>
      <div aria-busy="true" className="flex items-center gap-3">
        <Skeleton className="size-12" />
        <Skeleton className="h-4 w-48" />
        <span className="sr-only">Loading Items</span>
      </div>
      <div className="flex items-center gap-2">
        <FileText /> Saved as Raw
      </div>
    </div>
  ),
};
export const AgentConnections: Story = {
  render: () => (
    <div className="flex max-w-reading flex-col gap-4">
      <h1 className="text-h1">Connected agents</h1>
      {["Codex", "Claude Code"].map((agent) => (
        <Card key={agent}>
          <CardHeader>
            <CardTitle>{agent}</CardTitle>
            <CardDescription>Agent connection · Paired</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Switch
                id={`${agent.replaceAll(" ", "-")}-read`}
                defaultChecked
              />
              <Label htmlFor={`${agent.replaceAll(" ", "-")}-read`}>
                Read Items
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch id={`${agent.replaceAll(" ", "-")}-create`} />
              <Label htmlFor={`${agent.replaceAll(" ", "-")}-create`}>
                Create Items
              </Label>
            </div>
            <Button variant="destructive" className="w-fit">
              <Trash2 />
              Revoke
            </Button>
          </CardContent>
        </Card>
      ))}
    </div>
  ),
};
