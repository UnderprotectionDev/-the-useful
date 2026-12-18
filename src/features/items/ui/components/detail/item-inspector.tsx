import { ORPCError } from "@orpc/client";
import { useMutation } from "@tanstack/react-query";
import { Link, useHydrated } from "@tanstack/react-router";
import {
  ArrowUpRight,
  Bot,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Code,
  File,
  Globe,
  Image,
  List,
  Lock,
  Pencil,
  Plus,
  RotateCw,
  X,
} from "lucide-react";
import { useId, useState } from "react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@/components/ui/segmented-control";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MembershipPanel } from "@/features/collections/public";
import type {
  AssetAttributes,
  ContentNode,
} from "@/features/items/content/schema";
import {
  assetReferences,
  originalText,
} from "@/features/items/content/serialization";
import { useInvalidateItemLifecycle } from "@/features/items/hooks/use-invalidate-item-lifecycle";
import {
  formatOrigin,
  stanceLabels,
  stances,
  validityLabels,
} from "@/features/items/schemas";
import type { ItemDetail, UpdateItemInput } from "@/features/items/schemas";
import { ArchiveItemDialog } from "@/features/items/ui/components/archive-item-dialog";
import { DownloadButton } from "@/features/items/ui/components/content/detail-actions";
import {
  formatBytes,
  readingFiles,
} from "@/features/items/ui/components/content/detail-content";
import { lifecycleErrorMessage } from "@/features/items/ui/components/lifecycle-confirmation";
import { UnarchiveItemButton } from "@/features/items/ui/components/unarchive-item-button";
import { AddRelationshipDialog } from "@/features/items/ui/forms/add-relationship-dialog";
import { DeriveItemDialog } from "@/features/items/ui/forms/derive-item-dialog";
import { ValidityDialog } from "@/features/items/ui/forms/validity-dialog";
import { rpcQuery } from "@/lib/orpc/query";
import { cn } from "@/lib/utils";

import { InspectorFrame, InspectorSection } from "./item-page-layout";
import { ItemPath, SpaceSwatch } from "./item-path";
import {
  formatAgo,
  formatDay,
  formatShortDay,
  originName,
  relationshipLabel,
  StancePill,
  ValidityIcon,
} from "./item-record";

export type InspectorTab = "details" | "organize" | "history";

const stanceHelp = {
  unspecified: "No stance yet",
  inspiration: "Look at it, don't copy it",
  preference: "Use it unless there is a reason not to",
  rule: "Always follow it",
  alternative: "Another option to consider",
  avoid: "Kept as a counter-example",
} as const satisfies Record<ItemDetail["stance"], string>;

// Small owner updates from the Inspectors (Stance, Maturity, Tags, alt text).
export const useItemUpdate = (detail: Pick<ItemDetail, "id" | "revision">) => {
  const refresh = useInvalidateItemLifecycle(detail.id);
  const mutation = useMutation(
    rpcQuery.items.update.mutationOptions({
      onSuccess: refresh,
      onError: async (error) => {
        if (
          error instanceof ORPCError &&
          (error.code === "CONFLICT" || error.code === "NOT_FOUND")
        ) {
          await refresh();
        }
      },
    })
  );
  return {
    pending: mutation.isPending,
    error: mutation.isError
      ? lifecycleErrorMessage(mutation.error, "Unable to save. Try again.")
      : undefined,
    update: (
      patch: Omit<UpdateItemInput, "id" | "revision">,
      options?: { onSuccess?: () => void }
    ) => {
      mutation.mutate(
        { id: detail.id, revision: detail.revision, ...patch },
        options
      );
    },
  };
};

const InspectorRow = ({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) => (
  <div className="flex min-h-9 items-start gap-3 py-2 text-label">
    <dt className="w-[92px] shrink-0 text-subtle-foreground">{label}</dt>
    <dd className="min-w-0 flex-1 wrap-anywhere whitespace-pre-wrap">
      {children}
    </dd>
  </div>
);

// "In this Item": the top-level blocks worth jumping to.
const outlineEntries = (detail: ItemDetail) => {
  const { hidden } = readingFiles(detail);
  return (detail.content.doc.content ?? []).flatMap(
    (node: ContentNode, index) => {
      if (node.type === "heading") {
        return [{ index, icon: List, label: originalText(node) }];
      }
      if (node.type === "image") {
        return [
          {
            index,
            icon: Image,
            label:
              node.attrs.alt === null ||
              node.attrs.alt === undefined ||
              node.attrs.alt === ""
                ? node.attrs.filename
                : node.attrs.alt,
          },
        ];
      }
      if (node.type === "file") {
        return hidden.has(node.attrs.assetId)
          ? []
          : [{ index, icon: File, label: node.attrs.filename }];
      }
      if (node.type === "codeBlock") {
        return [
          {
            index,
            icon: Code,
            label:
              node.attrs?.filename ??
              `${node.attrs?.language ?? ""} code`.trim(),
          },
        ];
      }
      return [];
    }
  );
};

const scrollToBlock = (index: number) => {
  const block = document.querySelector(
    `[data-item-document] > div > :nth-child(${index + 1})`
  );
  block?.scrollIntoView({ behavior: "smooth", block: "start" });
};

const Outline = ({ detail }: { detail: ItemDetail }) => {
  const entries = outlineEntries(detail);
  const [current, setCurrent] = useState(entries[0]?.index);
  if (entries.length === 0) {
    return null;
  }
  return (
    <InspectorSection label="In this Item">
      <ul className="-mx-2 flex flex-col">
        {entries.map(({ index, icon: Icon, label }) => (
          <li key={index}>
            <button
              type="button"
              aria-current={current === index ? "true" : undefined}
              className="flex h-8 w-full items-center gap-2.5 rounded-sm px-2 text-left text-label text-muted-foreground hover:bg-accent focus-visible:focus-ring aria-[current]:bg-accent aria-[current]:text-foreground"
              onClick={() => {
                setCurrent(index);
                scrollToBlock(index);
              }}
            >
              <Icon aria-hidden="true" className="size-3.5 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          </li>
        ))}
      </ul>
    </InspectorSection>
  );
};

const fileType = (filename: string, mediaType: string) =>
  filename.includes(".")
    ? (filename.split(".").at(-1) ?? "").toUpperCase()
    : (mediaType.split("/").at(-1) ?? "").toUpperCase();

export const StoredFiles = ({
  detail,
  onEdit,
  editorFile,
  selectedId,
}: {
  detail: ItemDetail;
  // Edit mode: the file editor's id for a stored file it can open as text
  // (autosave replaces an edited file's asset), and opening it.
  editorFile?: (file: AssetAttributes) => string | undefined;
  onEdit?: (editorId: string) => void;
  selectedId?: string;
}) => {
  // Image dimensions, read from the loaded thumbnails.
  const [sizes, setSizes] = useState<Record<string, string>>({});
  const record = (assetId: string, image: HTMLImageElement) => {
    const size = `${image.naturalWidth} × ${image.naturalHeight}`;
    setSizes((previous) =>
      previous[assetId] === size ? previous : { ...previous, [assetId]: size }
    );
  };
  const files = [
    ...new Map(
      assetReferences(detail.content).map((file) => [file.assetId, file])
    ).values(),
  ];
  if (files.length === 0) {
    return null;
  }
  return (
    <InspectorSection
      label="Stored files"
      aside={
        <span className="text-caption text-subtle-foreground tabular-nums">
          {files.length}
        </span>
      }
    >
      <ul className="flex flex-col gap-1">
        {files.map((file) => {
          const editorId = editorFile?.(file);
          return (
            <li
              key={file.assetId}
              className={cn(
                "-mx-2 flex items-center gap-3 rounded-sm px-2 py-1.5",
                editorId !== undefined && selectedId === editorId && "bg-accent"
              )}
            >
              <span className="flex h-10 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xs border border-divider bg-code">
                {file.mediaType.startsWith("image/") ? (
                  <img
                    src={`/api/assets/${file.assetId}?view=inline`}
                    alt=""
                    className="size-full object-cover"
                    ref={(image) => {
                      if (
                        image !== null &&
                        image.complete &&
                        image.naturalWidth > 0
                      ) {
                        record(file.assetId, image);
                      }
                    }}
                    onLoad={(event) => {
                      record(file.assetId, event.currentTarget);
                    }}
                  />
                ) : (
                  <File
                    aria-hidden="true"
                    className="size-4 text-muted-foreground"
                  />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-label font-medium">
                  {file.relativePath ?? file.filename}
                </span>
                <span className="block text-caption text-subtle-foreground">
                  {[
                    sizes[file.assetId],
                    fileType(file.filename, file.mediaType),
                    formatBytes(file.size),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              {onEdit !== undefined && editorId !== undefined && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Edit ${file.filename}`}
                  className="text-muted-foreground"
                  onClick={() => {
                    onEdit(editorId);
                  }}
                >
                  <Pencil aria-hidden="true" />
                </Button>
              )}
              <DownloadButton
                path={`/api/assets/${file.assetId}`}
                filename={file.filename}
                label={`Download ${file.filename}`}
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground"
              />
            </li>
          );
        })}
      </ul>
    </InspectorSection>
  );
};

const SourceLinks = ({ detail }: { detail: ItemDetail }) => {
  const sources = detail.sources.filter(
    (source) =>
      source.url !== null ||
      source.project !== undefined ||
      source.document !== undefined
  );
  if (sources.length === 0) {
    return null;
  }
  return (
    <InspectorSection
      label="Source"
      aside={
        <span className="text-caption text-subtle-foreground">
          External link, not stored
        </span>
      }
    >
      {sources.map((source, index) => {
        const recorded = [source.project, source.commit, source.document]
          .filter(Boolean)
          .join(" · ");
        return source.url === null ? (
          <p key={index} className="text-label wrap-anywhere">
            {recorded}
          </p>
        ) : (
          <div key={index} className="flex min-w-0 flex-col gap-0.5">
            <a
              href={source.url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 rounded-xs text-label text-link hover:underline focus-visible:focus-ring"
            >
              <Globe
                aria-hidden="true"
                className="size-3.5 shrink-0 text-muted-foreground"
              />
              <span className="truncate">
                {source.url.replace(/^https?:\/\/(?<www>www\.)?/u, "")}
              </span>
              <ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0" />
            </a>
            {/* Project, commit and document recorded with the link. */}
            {recorded !== "" && (
              <p className="pl-[22px] text-caption wrap-anywhere text-subtle-foreground">
                {recorded}
              </p>
            )}
          </div>
        );
      })}
    </InspectorSection>
  );
};

const UseIt = ({ detail }: { detail: ItemDetail }) => {
  const usage = detail.usage ?? detail.skill?.usage ?? null;
  const rows = [
    { label: "Usage", value: usage },
    { label: "Scope", value: detail.scope },
    { label: "Compatibility", value: detail.compatibility },
    { label: "Version", value: detail.skill?.version ?? null },
  ].filter((row) => row.value !== null && row.value !== "");
  if (rows.length === 0) {
    return null;
  }
  return (
    <InspectorSection label="Use it">
      <dl className="flex flex-col">
        {rows.map((row) => (
          <InspectorRow key={row.label} label={row.label}>
            {row.value}
          </InspectorRow>
        ))}
      </dl>
    </InspectorSection>
  );
};

const Memberships = ({
  detail,
  refreshing,
  manage = false,
}: {
  detail: ItemDetail;
  refreshing: boolean;
  manage?: boolean;
}) => {
  const count = detail.memberships.length;
  return (
    <InspectorSection
      label={
        count === 0
          ? "In Inbox"
          : `In ${count} Collection${count === 1 ? "" : "s"}`
      }
      aside={
        manage && (
          <Dialog>
            <DialogTrigger
              render={
                <Button
                  variant="ghost"
                  size="sm"
                  className="-my-1 text-muted-foreground"
                />
              }
            >
              Manage
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Collections</DialogTitle>
                <DialogDescription>
                  Add this Item to a Collection or remove it from one.
                </DialogDescription>
              </DialogHeader>
              <MembershipPanel
                itemId={detail.id}
                memberships={detail.memberships}
                refreshing={refreshing}
              />
            </DialogContent>
          </Dialog>
        )
      }
    >
      {count > 0 && (
        <ul className="flex flex-col">
          {detail.memberships.map(({ collectionId, path }) => (
            <li key={collectionId}>
              <Link
                to="/collections/$collectionId"
                params={{ collectionId }}
                className="flex h-8 items-center gap-2.5 rounded-xs text-label hover:underline focus-visible:focus-ring"
              >
                <SpaceSwatch path={path} className="size-2" />
                <ItemPath path={path} spaceOnly className="truncate" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </InspectorSection>
  );
};

const TagChips = ({
  tags,
  onRemove,
}: {
  tags: string[];
  onRemove?: (tag: string) => void;
}) => (
  <ul className="flex flex-wrap gap-1.5">
    {tags.map((tag) => (
      <li
        key={tag}
        className="flex h-6 items-center gap-1 rounded-sm bg-secondary px-2 text-label"
      >
        {tag}
        {onRemove !== undefined && (
          <button
            type="button"
            aria-label={`Remove Tag ${tag}`}
            className="-mr-1 rounded-xs text-subtle-foreground hover:text-foreground focus-visible:focus-ring"
            onClick={() => {
              onRemove(tag);
            }}
          >
            <X aria-hidden="true" className="size-3" />
          </button>
        )}
      </li>
    ))}
  </ul>
);

const Tags = ({
  detail,
  editable,
}: {
  detail: ItemDetail;
  editable: boolean;
}) => {
  const update = useItemUpdate(detail);
  const [adding, setAdding] = useState(false);
  const [value, setValue] = useState("");
  if (!editable && detail.tags.length === 0) {
    return null;
  }
  return (
    <InspectorSection
      label="Tags"
      aside={
        editable &&
        !adding && (
          <Button
            variant="ghost"
            size="sm"
            className="-my-1 text-muted-foreground"
            onClick={() => {
              setAdding(true);
            }}
          >
            <Plus aria-hidden="true" />
            Add tag
          </Button>
        )
      }
    >
      <TagChips tags={detail.tags} />
      {adding && (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const tag = value.trim();
            if (tag !== "" && !detail.tags.includes(tag)) {
              update.update({ tags: [...detail.tags, tag] });
            }
            setValue("");
            setAdding(false);
          }}
        >
          <Input
            // oxlint-disable-next-line jsx-a11y/no-autofocus -- Opened on request to type the Tag.
            autoFocus
            aria-label="New Tag"
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setAdding(false);
              }
            }}
          />
          <Button type="submit" variant="outline" disabled={update.pending}>
            Add
          </Button>
        </form>
      )}
      {update.error !== undefined && (
        <p role="alert" className="text-label">
          {update.error}
        </p>
      )}
    </InspectorSection>
  );
};

// "pricing and toggle": a short English list.
const listing = (parts: string[]) =>
  parts.length < 2
    ? (parts[0] ?? "")
    : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1) ?? ""}`;

const tagPhrase = (tags: string[]) =>
  tags.length === 0
    ? []
    : [`${tags.length === 1 ? "tag" : "tags"} ${listing(tags)}`];

// Who supplied what on an agent-saved Item, from its attribution records.
// Agents never write the note, Stance, Maturity or Validity (ADR 0003), so
// those always belong to the owner.
const itemContributions = (detail: ItemDetail) => {
  const blocks = detail.content.doc.content ?? [];
  const agentBlocks = detail.agentContributions?.contentBlocks ?? [];
  const agentTags = detail.agentContributions?.tags ?? [];
  const keptAgentTags = detail.tags.filter((tag) => agentTags.includes(tag));
  const ownerTags = detail.tags.filter((tag) => !agentTags.includes(tag));
  const relationships = (origin: "agent" | "owner") =>
    detail.relationships.some(
      (relationship) =>
        (relationship.origin === "user") === (origin === "owner")
    )
      ? ["Related Items"]
      : [];
  const agent = [
    ...(agentBlocks.length > 0 ? ["Content"] : []),
    ...(detail.agentDescription === null ? [] : ["explanation"]),
    ...tagPhrase(keptAgentTags),
    ...relationships("agent"),
  ];
  const owner = [
    ...(blocks.some((_block, index) => !agentBlocks.includes(index))
      ? ["Content"]
      : []),
    ...(detail.notes === "" ? [] : ["Note"]),
    ...tagPhrase(ownerTags),
    ...relationships("owner"),
    ...(detail.maturity === "reviewed" ? ["review"] : []),
  ];
  return {
    agent: agent.join(", "),
    owner: owner.join(", "),
  };
};

const ContributionRow = ({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) => (
  <div className="flex items-start gap-3 py-1 text-label">
    <dt className="w-[52px] shrink-0 text-caption/[19px] text-subtle-foreground">
      {label}
    </dt>
    <dd className="min-w-0 flex-1 wrap-anywhere">{children}</dd>
  </div>
);

const AgentOrigin = ({ detail }: { detail: ItemDetail }) => {
  const agent = detail.origin !== "user";
  const contributions = itemContributions(detail);
  return (
    <InspectorSection label="Origin">
      <div className="flex items-center gap-2.5">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground">
          {agent ? (
            <Bot aria-hidden="true" className="size-3.5" />
          ) : (
            <span className="text-caption font-semibold">You</span>
          )}
        </span>
        <span className="min-w-0">
          <span className="block text-label font-medium">
            {agent
              ? `Saved by ${originName(detail.origin)}${
                  detail.createdByConnectionId === null ? "" : " via MCP"
                }`
              : "Saved by you"}
          </span>
          <span className="block text-caption text-subtle-foreground">
            {formatDay(detail.createdAt)}
          </span>
        </span>
      </div>
      {agent && (
        <dl className="flex flex-col pl-[38px]">
          {contributions.agent !== "" && (
            <ContributionRow label="Agent">
              {contributions.agent}
            </ContributionRow>
          )}
          {contributions.owner !== "" && (
            <ContributionRow label="You">{contributions.owner}</ContributionRow>
          )}
        </dl>
      )}
      {detail.agentEditLocked === true && (
        <div className="flex gap-2.5 pt-1">
          <Lock
            aria-hidden="true"
            className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
          />
          <div>
            <p className="text-label font-medium">Protected from agent edits</p>
            <p className="text-caption/[15px] text-subtle-foreground">
              {agent
                ? `You changed this Item, so ${originName(detail.origin)} can no longer revise it. Agents can still read it.`
                : "Agents can read this Item but can't change it."}
            </p>
          </div>
        </div>
      )}
      {detail.agentDescription !== null && (
        <div className="mt-1 rounded-md border border-divider bg-card px-3.5 py-3">
          <p className="pb-1 text-caption text-subtle-foreground">
            Agent explanation
            {detail.agentDescriptionOrigin !== null &&
              ` · ${originName(detail.agentDescriptionOrigin)}`}
          </p>
          <p className="text-label/[19px] text-muted-foreground">
            {detail.agentDescription}
          </p>
          {detail.agentObservation !== null && (
            <p className="pt-2 text-label/[19px] text-muted-foreground">
              {detail.agentObservation}
            </p>
          )}
        </div>
      )}
    </InspectorSection>
  );
};

const DatesFooter = ({
  detail,
  onHistory,
}: {
  detail: ItemDetail;
  onHistory: () => void;
}) => (
  <div className="flex items-center justify-between px-5 py-4 text-caption text-subtle-foreground">
    <span>
      Created {formatDay(detail.createdAt)} · Updated{" "}
      {formatAgo(detail.updatedAt)}
    </span>
    <button
      type="button"
      className="flex items-center gap-0.5 rounded-xs hover:text-foreground focus-visible:focus-ring"
      onClick={onHistory}
    >
      History
      <ChevronRight aria-hidden="true" className="size-3" />
    </button>
  </div>
);

const DetailsTab = ({
  detail,
  refreshing,
  onHistory,
}: {
  detail: ItemDetail;
  refreshing: boolean;
  onHistory: () => void;
}) => (
  <>
    <Outline detail={detail} />
    <StoredFiles detail={detail} />
    <SourceLinks detail={detail} />
    <UseIt detail={detail} />
    <Memberships detail={detail} refreshing={refreshing} />
    <Tags detail={detail} editable={false} />
    {detail.notes !== "" && (
      <InspectorSection label="Your note">
        <p className="text-body wrap-break-word whitespace-pre-wrap">
          {detail.notes}
        </p>
      </InspectorSection>
    )}
    <AgentOrigin detail={detail} />
    <DatesFooter detail={detail} onHistory={onHistory} />
  </>
);

const StateCard = ({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) => {
  const labelId = useId();
  return (
    <section
      aria-labelledby={labelId}
      className="flex min-w-0 flex-col gap-1.5 rounded-md border border-divider p-3"
    >
      <h4 id={labelId} className="text-caption text-subtle-foreground">
        {label}
      </h4>
      {children}
    </section>
  );
};

const cardTrigger =
  "flex w-full min-w-0 items-center gap-1.5 rounded-xs text-left text-label font-medium focus-visible:focus-ring disabled:opacity-50 [&_svg]:size-3.5 [&_svg]:shrink-0 [&>svg:last-child]:ml-auto";

const StanceCard = ({ detail }: { detail: ItemDetail }) => {
  const hydrated = useHydrated();
  const update = useItemUpdate(detail);
  return (
    <StateCard label="Stance">
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={!hydrated || update.pending}
          className={cardTrigger}
          aria-label={`Stance: ${stanceLabels[detail.stance]}`}
        >
          <StancePill stance={detail.stance} />
          <ChevronDown aria-hidden="true" className="text-subtle-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side="left"
          align="start"
          sideOffset={12}
          alignOffset={-40}
          className="w-[280px]"
        >
          <DropdownMenuGroup>
            <DropdownMenuLabel className="text-caption text-subtle-foreground">
              How agents should treat this Item
            </DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={detail.stance}
              onValueChange={(value) => {
                const stance = stances.find((entry) => entry === value);
                if (stance !== undefined && stance !== detail.stance) {
                  update.update({ stance });
                }
              }}
            >
              {stances.map((stance) => (
                <DropdownMenuRadioItem
                  closeOnClick
                  key={stance}
                  value={stance}
                  className="items-start gap-2.5 py-1.5 pr-3 data-checked:bg-accent [&>[data-slot=dropdown-menu-radio-item-indicator]]:hidden"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-0.5 flex size-3.5 shrink-0 items-center justify-center rounded-full border border-input",
                      stance === detail.stance && "border-primary"
                    )}
                  >
                    {stance === detail.stance && (
                      <span className="size-1.5 rounded-full bg-primary" />
                    )}
                  </span>
                  <span className="flex flex-col">
                    <span className="font-medium">{stanceLabels[stance]}</span>
                    <span className="text-caption text-subtle-foreground">
                      {stanceHelp[stance]}
                    </span>
                  </span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <span className="truncate text-caption text-subtle-foreground">
        {/* Agents never set Stance (ADR 0003). */}
        {detail.stance === "unspecified"
          ? stanceHelp.unspecified
          : "Set by you"}
      </span>
      {update.error !== undefined && (
        <p role="alert" className="text-caption">
          {update.error}
        </p>
      )}
    </StateCard>
  );
};

const MaturityCard = ({ detail }: { detail: ItemDetail }) => {
  const hydrated = useHydrated();
  const update = useItemUpdate(detail);
  return (
    <StateCard label="Maturity">
      <SegmentedControl
        aria-label="Maturity"
        value={detail.maturity}
        disabled={!hydrated || update.pending}
        className="self-start"
        onValueChange={(value) => {
          if (
            (value === "raw" || value === "reviewed") &&
            value !== detail.maturity
          ) {
            update.update({ maturity: value });
          }
        }}
      >
        <SegmentedControlItem value="raw" className="h-6 px-2.5">
          Raw
        </SegmentedControlItem>
        <SegmentedControlItem value="reviewed" className="h-6 px-2.5">
          Reviewed
        </SegmentedControlItem>
      </SegmentedControl>
      <span className="truncate text-caption text-subtle-foreground">
        {/* Only the owner changes Maturity (ADR 0003). */}
        {detail.maturity === "raw"
          ? "Not reviewed yet"
          : [
              "By you",
              detail.reviewedAt !== null && formatShortDay(detail.reviewedAt),
            ]
              .filter(Boolean)
              .join(" · ")}
      </span>
      {update.error !== undefined && (
        <p role="alert" className="text-caption">
          {update.error}
        </p>
      )}
    </StateCard>
  );
};

const LifecycleCard = ({
  detail,
  refreshing,
}: {
  detail: ItemDetail;
  refreshing: boolean;
}) => {
  const hydrated = useHydrated();
  const [archiving, setArchiving] = useState(false);
  const archived = detail.lifecycle === "archived";
  return (
    <StateCard label="Lifecycle">
      {archived ? (
        <>
          <span className="text-label font-semibold">Archived</span>
          <UnarchiveItemButton id={detail.id} refreshing={refreshing} />
        </>
      ) : (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger
              disabled={!hydrated || refreshing}
              className={cardTrigger}
              aria-label="Lifecycle: Active"
            >
              <CircleCheck
                aria-hidden="true"
                className="text-muted-foreground"
              />
              Active
              <ChevronDown
                aria-hidden="true"
                className="text-subtle-foreground"
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuRadioGroup
                value="active"
                onValueChange={(value) => {
                  if (value === "archived") {
                    setArchiving(true);
                  }
                }}
              >
                <DropdownMenuRadioItem closeOnClick value="active">
                  Active
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem closeOnClick value="archived">
                  Archived
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <span className="truncate text-caption text-subtle-foreground">
            Shown in normal browsing
          </span>
          <ArchiveItemDialog
            id={detail.id}
            title={detail.title}
            refreshing={refreshing}
            control={{ open: archiving, onOpenChange: setArchiving }}
          />
        </>
      )}
    </StateCard>
  );
};

const evidenceRows = (evidence: NonNullable<ItemDetail["verification"]>) => [
  { label: "Version", value: evidence.version },
  { label: "Scope", value: evidence.scope },
  { label: "Conditions", value: evidence.conditions },
  {
    label: "Checked",
    value: `${formatDay(evidence.date)} · by ${
      evidence.origin === "user" ? "you" : originName(evidence.origin)
    }`,
  },
  { label: "Note", value: evidence.notes },
];

const Evidence = ({
  evidence,
}: {
  evidence: NonNullable<ItemDetail["verification"]>;
}) => (
  <dl className="flex flex-col">
    {evidenceRows(evidence)
      .filter((row) => row.value !== "")
      .map((row) => (
        <InspectorRow key={row.label} label={row.label}>
          {row.value}
        </InspectorRow>
      ))}
  </dl>
);

const OrganizeTab = ({
  detail,
  refreshing,
}: {
  detail: ItemDetail;
  refreshing: boolean;
}) => {
  const editable = detail.lifecycle !== "trashed";
  const { verification } = detail;
  return (
    <ValidityDialog
      detail={detail}
      refreshing={refreshing}
      change={{
        render: (
          <button
            type="button"
            aria-label={`Validity: ${validityLabels[detail.validity]}`}
            className={cardTrigger}
          />
        ),
        children: (
          <>
            <ValidityIcon validity={detail.validity} />
            {validityLabels[detail.validity]}
            <ChevronDown
              aria-hidden="true"
              className="text-subtle-foreground"
            />
          </>
        ),
      }}
      verify={{
        render: <Button variant="outline" size="sm" className="-my-1" />,
        children: (
          <>
            <RotateCw aria-hidden="true" />
            {detail.verification !== null ||
            detail.verificationHistory.length > 0 ||
            detail.validity === "needs-reverification"
              ? "Reverify"
              : "Verify"}
          </>
        ),
      }}
      renderTriggers={({ change, verify }) => (
        <>
          <InspectorSection label="Stance & state">
            <div className="grid grid-cols-2 gap-2">
              <StanceCard detail={detail} />
              <MaturityCard detail={detail} />
              <StateCard label="Validity">
                {change}
                <span className="truncate text-caption text-subtle-foreground">
                  {verification === null
                    ? "Not verified"
                    : [verification.version, formatShortDay(verification.date)]
                        .filter(Boolean)
                        .join(" · ")}
                </span>
              </StateCard>
              <LifecycleCard detail={detail} refreshing={refreshing} />
            </div>
          </InspectorSection>
          <InspectorSection label="Verified against" aside={editable && verify}>
            {verification === null ? (
              <p className="text-label text-muted-foreground">
                No current verification recorded.
              </p>
            ) : (
              <Evidence evidence={verification} />
            )}
            <p className="text-caption/[15px] text-subtle-foreground">
              Meaning-preserving wording edits keep verification. Technical
              changes require reverification.
            </p>
          </InspectorSection>
        </>
      )}
    />
  );
};

const OrganizeRest = ({
  detail,
  refreshing,
}: {
  detail: ItemDetail;
  refreshing: boolean;
}) => (
  <>
    <Memberships detail={detail} refreshing={refreshing} manage />
    <Tags detail={detail} editable={detail.lifecycle !== "trashed"} />
    <InspectorSection
      label="Relationships"
      aside={
        <AddRelationshipDialog
          itemId={detail.id}
          refreshing={refreshing}
          trigger={{
            label: "Link Item",
            variant: "ghost",
            className: "-my-1 h-7 text-muted-foreground",
          }}
        />
      }
    >
      {detail.relationships.length === 0 ? (
        <p className="text-label text-muted-foreground">
          No Relationships yet.
        </p>
      ) : (
        <ul className="flex flex-col gap-4">
          {detail.relationships.map((relationship) => (
            <li
              key={`${relationship.sourceItemId}:${relationship.targetItemId}:${relationship.type}`}
              className="flex flex-col gap-1"
            >
              <span className="text-caption text-subtle-foreground">
                {relationshipLabel(detail.id, relationship)}
              </span>
              <span className="flex items-baseline justify-between gap-3">
                <Link
                  to="/items/$itemId"
                  params={{ itemId: relationship.otherItem.id }}
                  className="min-w-0 truncate rounded-xs text-label font-medium hover:underline focus-visible:focus-ring"
                >
                  {relationship.otherItem.title}
                </Link>
                {relationship.otherItem.itemType !== null && (
                  <span className="shrink-0 text-caption text-subtle-foreground">
                    {relationship.otherItem.itemType}
                  </span>
                )}
              </span>
              {relationship.otherItem.location !== undefined && (
                <span className="flex items-center gap-1.5 text-caption text-muted-foreground">
                  <SpaceSwatch
                    path={relationship.otherItem.location}
                    className="size-1.5"
                  />
                  <span className="truncate">
                    {relationship.otherItem.location}
                  </span>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <DeriveItemDialog
        source={{ id: detail.id, title: detail.title }}
        refreshing={refreshing}
      />
    </InspectorSection>
  </>
);

const HistoryTab = ({ detail }: { detail: ItemDetail }) => (
  <>
    <InspectorSection label="Timeline">
      <dl className="flex flex-col">
        <InspectorRow label="Created">
          {formatDay(detail.createdAt)} · {formatOrigin(detail.origin)}
        </InspectorRow>
        {detail.reviewedAt !== null && (
          <InspectorRow label="Reviewed">
            {formatDay(detail.reviewedAt)} · by you
          </InspectorRow>
        )}
        <InspectorRow label="Updated">
          {formatAgo(detail.updatedAt)}
        </InspectorRow>
        <InspectorRow label="Revision">{detail.revision}</InspectorRow>
      </dl>
    </InspectorSection>
    <InspectorSection label="Current verification">
      {detail.verification === null ? (
        <p className="text-label text-muted-foreground">
          No current verification recorded.
        </p>
      ) : (
        <Evidence evidence={detail.verification} />
      )}
    </InspectorSection>
    <InspectorSection label="Verification history">
      {detail.verificationHistory.length === 0 ? (
        <p className="text-label text-muted-foreground">
          No earlier verification.
        </p>
      ) : (
        <>
          <p className="text-caption/[15px] text-subtle-foreground">
            Previous verification evidence does not verify the current Content.
          </p>
          {detail.verificationHistory.map((evidence) => (
            <div
              key={evidence.revision}
              className="rounded-md border border-divider px-3"
            >
              <p className="pt-2 text-caption text-subtle-foreground">
                Retired {formatDay(evidence.retiredAt)}
              </p>
              <Evidence evidence={evidence} />
            </div>
          ))}
        </>
      )}
    </InspectorSection>
  </>
);

const tabClass =
  "h-12 flex-none px-0 text-label font-medium text-subtle-foreground data-active:font-semibold data-active:text-foreground";

// The read-mode Inspector (Paper 05.1 / 05.2): Details, Organize, History.
export const ItemInspector = ({
  detail,
  refreshing,
  tab,
  onTabChange,
  onClose,
  label = "Inspector",
  details,
}: {
  detail: ItemDetail;
  refreshing: boolean;
  tab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  onClose: () => void;
  // Edit mode names the panel and swaps in its editable Details tab.
  label?: string;
  details?: ReactNode;
}) => (
  <InspectorFrame label={label}>
    <Tabs
      value={tab}
      onValueChange={(value: unknown) => {
        if (
          value === "details" ||
          value === "organize" ||
          value === "history"
        ) {
          onTabChange(value);
        }
      }}
      className="min-h-0 flex-1 gap-0"
    >
      <h2 className="sr-only">{label ?? "Inspector"}</h2>
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-divider px-5">
        <TabsList variant="line" className="h-12 gap-5 p-0">
          <TabsTrigger value="details" className={tabClass}>
            Details
          </TabsTrigger>
          <TabsTrigger value="organize" className={tabClass}>
            Organize
          </TabsTrigger>
          <TabsTrigger value="history" className={tabClass}>
            History
          </TabsTrigger>
        </TabsList>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Close Inspector"
          className="text-subtle-foreground"
          onClick={onClose}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <TabsContent value="details">
          {details ?? (
            <DetailsTab
              detail={detail}
              refreshing={refreshing}
              onHistory={() => {
                onTabChange("history");
              }}
            />
          )}
        </TabsContent>
        <TabsContent value="organize">
          {detail.lifecycle !== "trashed" && (
            <OrganizeTab detail={detail} refreshing={refreshing} />
          )}
          <OrganizeRest detail={detail} refreshing={refreshing} />
        </TabsContent>
        <TabsContent value="history">
          <HistoryTab detail={detail} />
        </TabsContent>
      </div>
    </Tabs>
  </InspectorFrame>
);

export { TagChips };
