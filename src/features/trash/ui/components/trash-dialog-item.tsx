import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { ConfirmationItem } from "@/features/items/public";
import type { TrashedItemDetail } from "@/features/items/schemas";

export const countLabel = (count: number, noun: string) =>
  `${count} ${count === 1 ? noun : `${noun}s`}`;

export const TrashDialogItem = ({ detail }: { detail: TrashedItemDetail }) => (
  <ConfirmationItem
    title={detail.title}
    content={detail.content}
    caption={
      detail.itemType === null ? "In Trash" : `${detail.itemType} · In Trash`
    }
  />
);

// What a confirmation changes, group by group (Paper 17.3).
export const EffectSummary = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col gap-4 border-b border-border-raised pb-4">
    {children}
  </div>
);

export const EffectGroup = ({
  title,
  label = title,
  children,
}: {
  title: string;
  label?: string;
  children: ReactNode;
}) => (
  <section className="flex flex-col gap-2">
    <h3 className="text-label text-muted-foreground">{title}</h3>
    <ul aria-label={label} className="flex flex-col gap-2">
      {children}
    </ul>
  </section>
);

export const EffectRow = ({
  icon: Icon,
  detail,
  children,
}: {
  icon: LucideIcon;
  detail?: string;
  children: ReactNode;
}) => (
  <li className="flex items-start gap-3">
    <Icon
      aria-hidden="true"
      strokeWidth={1.75}
      className="mt-px size-4 shrink-0 text-muted-foreground"
    />
    <div className="flex min-w-0 flex-col gap-0.5 text-label wrap-anywhere">
      {children}
      {detail !== undefined && (
        <p className="text-caption tracking-normal text-muted-foreground">
          {detail}
        </p>
      )}
    </div>
  </li>
);
