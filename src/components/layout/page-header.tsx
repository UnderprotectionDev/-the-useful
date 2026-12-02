import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export const PageHeader = ({
  icon: Icon,
  title,
  description,
  badge,
  actions,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  badge?: ReactNode;
  actions?: ReactNode;
}) => (
  <header className="flex flex-wrap items-start justify-between gap-4">
    <div className="flex min-w-0 items-start gap-3.5">
      <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
        <Icon aria-hidden="true" className="size-6" />
      </div>
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="min-w-0 text-3xl font-semibold tracking-tight wrap-break-word">
            {title}
          </h1>
          {badge}
        </div>
        {description !== undefined && description !== "" && (
          <p className="text-sm wrap-break-word whitespace-pre-wrap text-muted-foreground sm:text-base">
            {description}
          </p>
        )}
      </div>
    </div>
    {actions}
  </header>
);
