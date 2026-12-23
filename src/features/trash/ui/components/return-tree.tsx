import { ChevronDown } from "lucide-react";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ReturnFolderIcon, ReturnsIcon } from "@/components/ui/icons";
import { SpaceSwatch } from "@/features/items/public";
import { cn } from "@/lib/utils";

interface Membership {
  collectionId: string;
  path: string;
}

type Outcome = "Returns" | "Deleted";

const OutcomeLabel = ({ outcome }: { outcome: Outcome }) => (
  <span className="flex shrink-0 items-center gap-1 text-caption tracking-normal text-subtle-foreground">
    {outcome === "Returns" && (
      <ReturnsIcon aria-hidden="true" className="size-3 shrink-0 stroke-2" />
    )}
    {outcome}
  </span>
);

// The Memberships by Space, with what Restore does to each (Paper 08.2).
export const ReturnTree = ({
  memberships,
  removed,
}: {
  memberships: Membership[];
  removed: Membership[];
}) => {
  const spaces = new Map<
    string,
    { self?: Outcome; children: (Membership & { outcome: Outcome })[] }
  >();
  const add = (entries: Membership[], outcome: Outcome) => {
    for (const { collectionId, path } of entries) {
      const [space = path, ...rest] = path.split(" / ");
      const group = spaces.get(space) ?? { children: [] };
      if (rest.length === 0) {
        group.self = outcome;
      } else {
        group.children.push({ collectionId, path: rest.join(" / "), outcome });
      }
      spaces.set(space, group);
    }
  };
  add(memberships, "Returns");
  add(removed, "Deleted");
  return [...spaces].map(([space, { self, children }]) => (
    <Collapsible key={space} defaultOpen className="flex flex-col">
      <div className="flex h-8 items-center px-2">
        <CollapsibleTrigger
          disabled={children.length === 0}
          className="group flex min-w-0 flex-1 items-center rounded-sm text-left outline-none focus-visible:focus-ring"
        >
          <span className="grid size-4 shrink-0 place-items-center">
            {children.length > 0 && (
              <ChevronDown
                aria-hidden="true"
                className="size-3 -rotate-90 stroke-[1.6] text-muted-foreground group-data-panel-open:rotate-0"
              />
            )}
          </span>
          <span className="grid size-4 shrink-0 place-items-center">
            <SpaceSwatch path={space} className="size-2" />
          </span>
          <span className="min-w-0 truncate pl-2 font-semibold">{space}</span>
        </CollapsibleTrigger>
        {self !== undefined && <OutcomeLabel outcome={self} />}
      </div>
      <CollapsibleContent
        render={<ul aria-label={`Collections in ${space}`} />}
      >
        {children.map(({ collectionId, path, outcome }) => (
          <li
            key={collectionId}
            className={cn(
              "flex min-h-8 items-center gap-2 pr-2 pl-10",
              outcome === "Deleted" && "text-subtle-foreground"
            )}
          >
            <span className="grid size-4 shrink-0 place-items-center">
              <ReturnFolderIcon
                aria-hidden="true"
                className="size-[15px] stroke-[1.6] text-muted-foreground"
              />
            </span>
            <span className="min-w-0 flex-1 wrap-anywhere">{path}</span>
            <OutcomeLabel outcome={outcome} />
          </li>
        ))}
      </CollapsibleContent>
    </Collapsible>
  ));
};
