import {
  Code,
  FileIcon,
  FileText,
  ImageIcon,
  Link as LinkIcon,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { createElement } from "react";

import type { ItemDetail } from "@/features/items/schemas";

const contentIcons: Partial<Record<string, LucideIcon>> = {
  codeBlock: Code,
  image: ImageIcon,
  file: FileIcon,
  linkBlock: LinkIcon,
};

// The Item a confirmation acts on (Paper 17.3). The tile names its leading
// Content; the Item itself stays visible behind the dialog.
export const ConfirmationItem = ({
  title,
  content,
  caption,
}: {
  title: string;
  content?: ItemDetail["content"];
  caption?: string;
}) => {
  const lead = content?.doc.content.find(({ type }) => type in contentIcons);
  return (
    <div className="flex items-center gap-3 border-b border-border-raised pb-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-sm bg-accent text-muted-foreground">
        {createElement(contentIcons[lead?.type ?? ""] ?? FileText, {
          "aria-hidden": true,
          strokeWidth: 1.75,
          className: "size-4",
        })}
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-body font-semibold wrap-anywhere">{title}</p>
        {caption !== undefined && (
          <p className="text-caption tracking-normal text-muted-foreground">
            {caption}
          </p>
        )}
      </div>
    </div>
  );
};
