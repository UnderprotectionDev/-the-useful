import { Link } from "@tanstack/react-router";
import { ArrowRightLeft } from "lucide-react";
import type { ReactNode } from "react";

import { originName } from "@/features/items/schemas";
import type { ItemSuccessor } from "@/features/items/schemas";
import { cn } from "@/lib/utils";

export const Notice = ({
  icon,
  title,
  aside,
  action,
  children,
  raised = false,
  label,
}: {
  icon: ReactNode;
  title: string;
  aside?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  raised?: boolean;
  label: string;
}) => (
  <section
    aria-label={label}
    className={cn(
      "flex flex-col gap-1.5 rounded-md border border-border p-4",
      raised && "bg-card"
    )}
  >
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <h2 className="flex items-center gap-3 text-body-sm/[19px] font-medium [&_svg]:size-4 [&_svg]:shrink-0">
        {icon}
        {title}
      </h2>
      {aside !== undefined && (
        <span className="shrink-0 font-mono text-caption text-subtle-foreground">
          {aside}
        </span>
      )}
      {action}
    </div>
    <div className="flex flex-col gap-0.5 pl-7">{children}</div>
  </section>
);

const successorFacts = ({ lifecycle, validity, origin }: ItemSuccessor) =>
  [
    lifecycle === "archived" && "Archived",
    validity === "deprecated" && "Deprecated",
    origin !== "user" && `Added by ${originName(origin)}`,
  ]
    .filter(Boolean)
    .join(" · ");

// A state of the Paper 07.3 notice, read from the supersedes Relationships:
// it stands whatever the Item's Validity is and changes none of its states.
export const SupersededNotice = ({
  successors,
  action,
}: {
  successors: ItemSuccessor[];
  action?: ReactNode;
}) => (
  <Notice
    action={action}
    label="Superseded"
    icon={
      <ArrowRightLeft aria-hidden="true" className="text-muted-foreground" />
    }
    title="Superseded"
  >
    <ul data-superseded="" className="flex flex-col gap-2">
      {successors.map((successor) => {
        const facts = successorFacts(successor);
        return (
          <li key={successor.id} className="flex flex-col gap-0.5">
            <p className="text-body-sm/[19px] wrap-anywhere">
              Use{" "}
              <Link
                to="/items/$itemId"
                params={{ itemId: successor.id }}
                className="rounded-xs text-link hover:underline focus-visible:focus-ring"
              >
                {successor.title}
              </Link>{" "}
              instead.
            </p>
            {successor.scope !== null && successor.scope.trim() !== "" && (
              <p className="text-body-sm/[19px] wrap-anywhere text-muted-foreground">
                Applies to {successor.scope}
              </p>
            )}
            {facts !== "" && (
              <p className="text-caption wrap-anywhere text-subtle-foreground">
                {facts}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  </Notice>
);
