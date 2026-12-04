import type { Meta, StoryObj } from "@storybook/react-vite";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { cn } from "@/lib/utils";

const accordionTrigger =
  "rounded-xs py-3.5 text-body font-normal hover:no-underline aria-expanded:font-medium **:data-[slot=accordion-trigger-icon]:text-muted-foreground aria-expanded:**:data-[slot=accordion-trigger-icon]:text-foreground";

const AccordionDemo = () => (
  <Accordion
    multiple
    defaultValue={["setup"]}
    className="max-w-reading border-t border-divider"
  >
    <AccordionItem value="setup" className="border-b border-divider">
      <AccordionTrigger className={accordionTrigger}>Setup</AccordionTrigger>
      <AccordionContent className="flex flex-col gap-2.5 pb-[18px]">
        <p className="text-body-sm text-muted-foreground">
          Add the MCP server to your agent config, then restart the client. The
          server reads the Engineering Space by default.
        </p>
        <p className="rounded-md border bg-card px-3 py-2.5 font-mono text-mono text-foreground">
          bunx useful-parts-mcp --space engineering
        </p>
      </AccordionContent>
    </AccordionItem>
    <AccordionItem value="caveats" className="border-b border-divider">
      <AccordionTrigger className={accordionTrigger}>
        <span className="flex items-center gap-2">
          Caveats
          <span className="text-label text-muted-foreground">
            <span className="font-mono text-mono-sm text-warning">2</span> need
            reverification
          </span>
        </span>
      </AccordionTrigger>
      <AccordionContent className="pb-[18px]">
        <ul className="flex flex-col gap-1.5 text-body-sm text-muted-foreground">
          <li>Rate limit is 120 requests per minute. Needs reverification.</li>
          <li>Search skips Archived Items. Needs reverification.</li>
        </ul>
      </AccordionContent>
    </AccordionItem>
    <AccordionItem value="related" className="border-b border-divider">
      <AccordionTrigger className={accordionTrigger}>
        Related Items
      </AccordionTrigger>
      <AccordionContent className="pb-[18px]">
        <ul className="flex flex-col gap-1.5 text-body-sm text-muted-foreground">
          <li>Accessible breadcrumb · Engineering / UI / Navigation</li>
          <li>Research skill · AI &amp; Workflows / Skills</li>
        </ul>
      </AccordionContent>
    </AccordionItem>
    <AccordionItem value="history" disabled className="border-b border-divider">
      <AccordionTrigger
        className={cn(accordionTrigger, "data-disabled:opacity-disabled")}
      >
        Agent history · no entries
      </AccordionTrigger>
    </AccordionItem>
  </Accordion>
);

const meta = {
  title: "Components/Accordion",
  component: Accordion,
} satisfies Meta<typeof Accordion>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Details: Story = { render: () => <AccordionDemo /> };
