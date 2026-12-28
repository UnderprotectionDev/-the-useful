import { useForm } from "@tanstack/react-form";
import { Link, useHydrated } from "@tanstack/react-router";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Code,
  File,
  FileCode,
  Folder,
  Globe,
  Image,
  LayoutGrid,
  Link2,
  List,
  Lock,
  Pencil,
  Plus,
  Search,
  User,
  X,
} from "lucide-react";
import { useId, useState } from "react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldError } from "@/components/ui/field";
import { ActiveIcon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AgentMark } from "@/features/agent-access/public";
import { isTextMediaType } from "@/features/assets/public";
import { MembershipPanel } from "@/features/collections/public";
import type {
  AssetAttributes,
  ContentNode,
} from "@/features/items/content/schema";
import {
  assetReferences,
  originalText,
} from "@/features/items/content/serialization";
import { useRemoveRelationship } from "@/features/items/hooks/use-remove-relationship";
import { useTagUpdate } from "@/features/items/hooks/use-tag-update";
import {
  typedTags,
  formatOrigin,
  itemTagLimit,
  validityLabels,
} from "@/features/items/schemas";
import type { ItemDetail } from "@/features/items/schemas";
import { ArchiveItemDialog } from "@/features/items/ui/components/archive-item-dialog";
import {
  copyItemLink,
  DownloadButton,
} from "@/features/items/ui/components/content/detail-actions";
import {
  agentFileLabels,
  formatBytes,
  readingFiles,
} from "@/features/items/ui/components/content/detail-files";
import { originalImageSize } from "@/features/items/ui/components/content/image-size";
import { UnarchiveItemButton } from "@/features/items/ui/components/unarchive-item-button";
import { AddRelationshipDialog } from "@/features/items/ui/forms/add-relationship-dialog";
import { DeriveItemDialog } from "@/features/items/ui/forms/derive-item-dialog";
import { cn } from "@/lib/utils";

import {
  cardTrigger,
  Evidence,
  ItemAssessment,
  StateCard,
} from "./item-assessment";
import { InspectorFrame, InspectorSection } from "./item-page-layout";
import { ItemPath, SpaceSwatch } from "./item-path";
import { ValidityIcon } from "./item-record";
import {
  formatAgo,
  formatDay,
  isFilePage,
  originName,
} from "./item-record-fields";
import { relationshipLabel } from "./relationship-label";

export type InspectorTab = "details" | "organize" | "history";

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
  const fileLabel = agentFileLabels(detail);
  const template = detail.templates?.[0]?.blockIndex === null;
  return (detail.content.doc.content ?? []).flatMap(
    (node: ContentNode, index) => {
      if (node.type === "heading") {
        if (template && index === 0 && node.attrs.level === 1) {
          return [];
        }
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
          : [
              {
                index,
                // An Agent's stored text file reads as code (Paper 14.5).
                icon:
                  isTextMediaType(node.attrs.mediaType) &&
                  fileLabel(node.attrs) !== null
                    ? Code
                    : File,
                label: node.attrs.filename,
              },
            ];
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
  const [current, setCurrent] = useState<number | undefined>(
    detail.templates?.[0]?.blockIndex === null ? undefined : entries[0]?.index
  );
  if (entries.length === 0) {
    return null;
  }
  return (
    <InspectorSection label="In this Item" className="gap-2 pb-3">
      <ul className="-mx-2 flex flex-col gap-0.5">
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
              <Icon
                aria-hidden="true"
                className="size-3.5 shrink-0 text-muted-foreground"
              />
              <span className={cn("truncate", Icon === File && "font-mono")}>
                {label}
              </span>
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
  tree,
  treeAssetIds,
}: {
  detail: ItemDetail;
  // Edit mode: the file editor's id for a stored file it can open as text
  // (autosave replaces an edited file's asset), and opening it.
  editorFile?: (file: AssetAttributes) => string | undefined;
  onEdit?: (editorId: string) => void;
  selectedId?: string;
  tree?: ReactNode;
  treeAssetIds?: ReadonlySet<string>;
}) => {
  // Image dimensions, oriented by the loaded thumbnails.
  const [sizes, setSizes] = useState<Record<string, string>>({});
  const record = (assetId: string, image: HTMLImageElement) => {
    const stored = detail.imageSizes?.[assetId];
    const original = stored && originalImageSize(image, stored);
    if (!original) {
      return;
    }
    const size = `${original.width} × ${original.height}`;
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
  const fileLabel = agentFileLabels(detail);
  return (
    <InspectorSection
      label="Stored files"
      aside={
        <span className="text-caption text-subtle-foreground tabular-nums">
          {files.length}
        </span>
      }
    >
      {tree}
      <ul className="flex flex-col gap-1 empty:hidden">
        {files
          .filter((file) => treeAssetIds?.has(file.assetId) !== true)
          .map((file) => {
            const editorId = editorFile?.(file);
            const agentLabel = fileLabel(file);
            const FileIcon =
              agentLabel !== null && isTextMediaType(file.mediaType)
                ? FileCode
                : File;
            return (
              <li
                key={file.assetId}
                className={cn(
                  "-mx-2 flex items-center gap-3 rounded-sm px-2 py-1.5",
                  editorId !== undefined &&
                    selectedId === editorId &&
                    "bg-accent"
                )}
              >
                <span className="flex h-10 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xs border border-divider bg-code">
                  {file.mediaType.startsWith("image/") ? (
                    <img
                      src={`/api/assets/${file.assetId}?view=thumbnail`}
                      alt=""
                      loading="lazy"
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
                    <FileIcon
                      aria-hidden="true"
                      className="size-4 text-muted-foreground"
                    />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-mono text-label font-medium">
                    {file.relativePath ?? file.filename}
                  </span>
                  <span className="block font-mono text-caption tracking-normal text-subtle-foreground">
                    {agentLabel ??
                      [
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

const UseIt = ({
  detail,
  onHistory,
}: {
  detail: ItemDetail;
  onHistory?: () => void;
}) => {
  const usage = detail.usage ?? detail.skill?.usage ?? null;
  const rows = [
    { label: "Usage", value: usage },
    { label: "Scope", value: detail.scope },
    { label: "Compatibility", value: detail.compatibility },
    { label: "Version", value: detail.skill?.version ?? null },
  ].filter((row) => row.value !== null && row.value !== "");
  const hasValidity =
    onHistory !== undefined &&
    !detail.skill &&
    detail.validity !== "unspecified";
  if (rows.length === 0 && !hasValidity) {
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
        {hasValidity && (
          <InspectorRow label="Validity">
            <span className="flex items-center gap-2 [&_svg]:size-3.5 [&_svg]:shrink-0">
              <ValidityIcon validity={detail.validity} />
              {validityLabels[detail.validity]}
              {(detail.verification?.version ?? "") === ""
                ? ""
                : ` against ${detail.verification?.version}`}
            </span>
            {detail.verification && (
              <span className="ml-6 block text-caption text-subtle-foreground">
                {formatDay(detail.verification.date)}
              </span>
            )}
            <Button
              variant="link"
              size="sm"
              className="mt-1 ml-6 h-auto p-0 text-link"
              onClick={onHistory}
            >
              Verification history
            </Button>
          </InspectorRow>
        )}
      </dl>
    </InspectorSection>
  );
};

const Memberships = ({ detail }: { detail: ItemDetail }) => {
  const count = detail.memberships.length;
  return (
    <InspectorSection
      label={
        count === 0
          ? "In Inbox"
          : `In ${count} Collection${count === 1 ? "" : "s"}`
      }
      className="gap-2 pb-3"
    >
      {count > 0 && (
        <ul className="flex flex-col gap-1">
          {detail.memberships.map(
            ({ collectionId, path, createdByConnectionId }) => (
              <li key={collectionId} className="flex items-center gap-2.5">
                <Link
                  to="/collections/$collectionId"
                  params={{ collectionId }}
                  className="flex h-8 min-w-0 items-center gap-2.5 rounded-xs text-label hover:underline focus-visible:focus-ring"
                >
                  <SpaceSwatch path={path} className="size-2" />
                  <ItemPath path={path} spaceOnly className="truncate" />
                </Link>
                {/* Only this Item's own connection is named (Paper 14.5). */}
                {detail.createdByConnectionId !== null &&
                  createdByConnectionId === detail.createdByConnectionId &&
                  detail.origin !== "user" && (
                    <span className="shrink-0 text-caption tracking-caption text-subtle-foreground">
                      Created by {originName(detail.origin)}
                    </span>
                  )}
              </li>
            )
          )}
        </ul>
      )}
    </InspectorSection>
  );
};

const TagChips = ({
  tags,
  disabled,
  onRemove,
}: {
  tags: string[];
  disabled?: boolean;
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
            disabled={disabled}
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
  const update = useTagUpdate(detail);
  const [adding, setAdding] = useState(false);
  const errorId = useId();
  const form = useForm({
    defaultValues: { tag: "" },
    onSubmit: ({ value, formApi }) => {
      const tags = typedTags
        .parse(value.tag)
        .filter((tag) => !detail.tags.includes(tag));
      const close = () => {
        formApi.reset();
        setAdding(false);
      };
      if (tags.length === 0) {
        close();
      } else {
        update.update(
          { tags: [...detail.tags, ...tags] },
          { onSuccess: close }
        );
      }
    },
  });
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
      <TagChips
        tags={detail.tags}
        disabled={update.pending}
        onRemove={editable ? update.removeTag : undefined}
      />
      {adding && (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <form.Field
            name="tag"
            validators={{
              onSubmit: typedTags.refine(
                (tags) =>
                  new Set([...detail.tags, ...tags]).size <= itemTagLimit,
                `An Item can have at most ${itemTagLimit} Tags.`
              ),
            }}
          >
            {(field) => (
              <Field
                className="min-w-0 flex-1"
                data-invalid={!field.state.meta.isValid}
              >
                <Input
                  // oxlint-disable-next-line jsx-a11y/no-autofocus -- Opened on request to type the Tag.
                  autoFocus
                  aria-label="New Tag"
                  placeholder="Separate Tags with commas"
                  aria-invalid={!field.state.meta.isValid}
                  aria-describedby={
                    field.state.meta.isValid ? undefined : errorId
                  }
                  value={field.state.value}
                  onChange={(event) => {
                    field.handleChange(event.target.value);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      setAdding(false);
                    }
                  }}
                />
                <FieldError id={errorId} errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>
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
    : [`${tags.length === 1 ? "Tag" : "Tags"} ${listing(tags)}`];

const isNamedFile = (node: ContentNode) =>
  node.type === "file" ||
  node.type === "image" ||
  (node.type === "codeBlock" && typeof node.attrs?.filename === "string");

// "Title, summary, body and 2 files": what a set of Content blocks adds up to.
const blockPhrase = (nodes: ContentNode[]) => {
  const files = nodes.filter(isNamedFile).length;
  return [
    ...(nodes.length > files ? ["body"] : []),
    ...(files === 0 ? [] : [`${files} ${files === 1 ? "file" : "files"}`]),
  ];
};

const sentenceList = (parts: string[]) => {
  const text = parts.join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

// Who supplied what on an agent-saved Item, from its attribution records.
// Agents never write the note, Stance, Maturity or Validity (ADR 0003), so
// those always belong to the owner. The explanation has its own card.
const itemContributions = (detail: ItemDetail) => {
  const blocks = detail.content.doc.content ?? [];
  const contribution = detail.agentContributions;
  const agentBlocks = new Set(contribution?.contentBlocks);
  const agentTags = contribution?.tags ?? [];
  const keptAgentTags = detail.tags.filter((tag) => agentTags.includes(tag));
  const ownerTags = detail.tags.filter((tag) => !agentTags.includes(tag));
  const relationships = (origin: "agent" | "owner") => {
    const titles = detail.relationships
      .filter(
        (relationship) =>
          (relationship.origin === "user") === (origin === "owner")
      )
      .map(({ otherItem }) => otherItem.title);
    return titles.length === 0
      ? []
      : [
          `${titles.length === 1 ? "Relationship" : "Relationships"} to ${listing(titles)}`,
        ];
  };
  // Sub-Collections this connection opened and filed the Item into.
  const subCollections = detail.memberships
    .filter(
      ({ createdByConnectionId }) =>
        detail.createdByConnectionId !== null &&
        createdByConnectionId === detail.createdByConnectionId
    )
    .map(({ path }) => path.split(" / ").at(-1) ?? path);
  const agentTitle = contribution?.title === true;
  const agentSummary = contribution?.summary === true;
  const agent = [
    ...(agentTitle ? ["title"] : []),
    ...(agentSummary ? ["summary"] : []),
    ...blockPhrase(blocks.filter((_block, index) => agentBlocks.has(index))),
    ...tagPhrase(keptAgentTags),
    ...relationships("agent"),
    ...(subCollections.length === 0
      ? []
      : [
          `${subCollections.length === 1 ? "sub‑Collection" : "sub‑Collections"} ${listing(subCollections)}`,
        ]),
  ];
  const owner = [
    ...(contribution && !agentTitle ? ["title"] : []),
    ...(contribution && !agentSummary && detail.description !== null
      ? ["summary"]
      : []),
    ...blockPhrase(blocks.filter((_block, index) => !agentBlocks.has(index))),
    ...(detail.notes === "" ? [] : ["note"]),
    ...tagPhrase(ownerTags),
    ...relationships("owner"),
    ...(detail.maturity === "reviewed" ? ["review"] : []),
  ];
  return {
    agent: sentenceList(agent),
    owner: sentenceList(owner),
  };
};

const ContributionRow = ({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) => (
  <div className="flex items-baseline gap-2">
    <dt className="w-14 shrink-0 text-caption tracking-caption wrap-anywhere text-subtle-foreground">
      {label}
    </dt>
    <dd className="min-w-0 flex-1 text-label wrap-anywhere text-muted-foreground">
      {children}
    </dd>
  </div>
);

const OriginContributions = ({
  agent,
  detail,
}: {
  agent: string;
  detail: ItemDetail;
}) => {
  const contributions = itemContributions(detail);
  if (contributions.agent === "" && contributions.owner === "") {
    return null;
  }
  return (
    <dl className="flex flex-col gap-1.5 pl-[38px]">
      {contributions.agent !== "" && (
        <ContributionRow label={agent}>{contributions.agent}</ContributionRow>
      )}
      {contributions.owner !== "" && (
        <ContributionRow label="You">{contributions.owner}</ContributionRow>
      )}
    </dl>
  );
};

const AgentExplanation = ({ detail }: { detail: ItemDetail }) =>
  detail.agentDescription === null ? null : (
    <>
      <p className="-mb-1.5 pt-1 text-caption tracking-caption text-subtle-foreground">
        Agent explanation
        {detail.agentDescriptionOrigin !== null &&
          ` · ${originName(detail.agentDescriptionOrigin)}`}
      </p>
      <div className="rounded-md border border-divider bg-card px-3.5 py-3">
        <p className="text-body-sm text-muted-foreground">
          {detail.agentDescription}
        </p>
        {detail.agentObservation !== null && (
          <p className="pt-2 text-body-sm text-muted-foreground">
            {detail.agentObservation}
          </p>
        )}
      </div>
    </>
  );

const AgentOrigin = ({ detail }: { detail: ItemDetail }) => {
  const agent = detail.origin === "user" ? null : originName(detail.origin);
  // Only agent connections (not AI services) may revise their own Items.
  const revisable =
    agent !== null &&
    detail.createdByConnectionId !== null &&
    detail.agentEditLocked !== true &&
    detail.maturity === "raw" &&
    detail.lifecycle === "active";
  return (
    <InspectorSection label="Origin" className="gap-3">
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full">
            {agent === null ? (
              <span className="flex size-7 items-center justify-center rounded-full border border-border text-muted-foreground">
                <User aria-hidden="true" className="size-3.5" />
              </span>
            ) : (
              <AgentMark name={agent} />
            )}
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-label font-medium">
              {agent === null
                ? "Saved by you"
                : `Saved by ${agent}${
                    detail.createdByConnectionId === null ? "" : " via MCP"
                  }`}
            </span>
            <span className="font-mono text-caption tracking-normal text-subtle-foreground">
              {formatDay(detail.createdAt)}
            </span>
          </span>
        </div>
        {agent !== null && (
          <OriginContributions agent={agent} detail={detail} />
        )}
        {revisable && (
          <p className="pt-1 pl-[38px] text-label">
            With Create, {agent} can fix its own untouched Active, Raw Item at
            the latest revision.
          </p>
        )}
        {detail.agentEditLocked === true && !isFilePage(detail) && (
          <div className="flex items-start gap-2.5 pt-1">
            <span className="flex h-[18px] w-7 shrink-0 items-center justify-center">
              <Lock
                aria-hidden="true"
                className="size-3.5 text-muted-foreground"
              />
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="text-label">Protected from agent edits</p>
              <p className="text-caption/[15px] tracking-normal text-subtle-foreground">
                {agent === null
                  ? "Agents can read this Item but can’t change it."
                  : "Your first change permanently ended agent edits. Returning to Raw or Active, or restoring this Item, won’t reopen editing."}
              </p>
            </div>
          </div>
        )}
      </div>
      <AgentExplanation detail={detail} />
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
  <div className="flex items-center justify-between px-5 py-3.5 text-caption tracking-normal text-subtle-foreground">
    {/* A minute can pass between the server's text and hydration. */}
    <span className="font-mono" suppressHydrationWarning>
      Created {formatDay(detail.createdAt)} · Updated{" "}
      {detail.origin === "user"
        ? formatAgo(detail.updatedAt)
        : formatDay(detail.updatedAt)}
    </span>
    <button
      type="button"
      className="flex items-center gap-1 rounded-xs text-muted-foreground hover:text-foreground focus-visible:focus-ring"
      onClick={onHistory}
    >
      History
      <ChevronRight aria-hidden="true" className="size-3.5" />
    </button>
  </div>
);

const DetailsTab = ({
  detail,
  onHistory,
  fileWorkspace = false,
  storedFiles,
  onAddNote,
}: {
  detail: ItemDetail;
  onHistory: () => void;
  fileWorkspace?: boolean;
  storedFiles?: ReactNode;
  onAddNote?: () => void;
}) => (
  <>
    {!fileWorkspace && (
      <>
        <Outline detail={detail} />
        {!isFilePage(detail) &&
          (storedFiles ?? <StoredFiles detail={detail} />)}
        <SourceLinks detail={detail} />
        <UseIt detail={detail} />
      </>
    )}
    <Memberships detail={detail} />
    {detail.lifecycle === "archived" && (
      <InspectorSection label="Available now" className="text-label">
        <div className="flex flex-col gap-3">
          <button
            type="button"
            className="flex items-center gap-2 self-start rounded-xs hover:underline focus-visible:focus-ring"
            onClick={() => {
              void copyItemLink(detail);
            }}
          >
            <Link2 aria-hidden="true" className="size-3.5" /> Item link
          </button>
          <Link
            to="/search"
            search={{
              query: detail.title,
              includeArchived: true,
              includeDeprecated: detail.validity === "deprecated" || undefined,
            }}
            className="flex items-center gap-2 hover:underline"
          >
            <Search aria-hidden="true" className="size-3.5" /> History search
          </Link>
        </div>
        <p className="text-caption text-subtle-foreground">
          Hidden while archived
        </p>
        <p className="flex items-center gap-2">
          <LayoutGrid aria-hidden="true" className="size-3.5" /> All Items
        </p>
        <p className="flex items-center gap-2">
          <Folder aria-hidden="true" className="size-3.5" /> Collection lists
        </p>
      </InspectorSection>
    )}
    <Tags detail={detail} editable={false} />
    {detail.notes === "" ? (
      onAddNote !== undefined &&
      !isFilePage(detail) && (
        <InspectorSection label="Your note">
          <button
            type="button"
            className="self-start rounded-xs text-body text-subtle-foreground hover:text-foreground focus-visible:focus-ring"
            onClick={onAddNote}
          >
            Add a note
          </button>
        </InspectorSection>
      )
    ) : (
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

export const FileInspectorDetails = ({
  detail,
  tree,
  onHistory,
}: {
  detail: ItemDetail;
  tree: ReactNode;
  onHistory: () => void;
}) => (
  <>
    <InspectorSection
      label="Stored files"
      className="gap-2 px-3 pt-5 pb-3 [&>div:first-child]:px-2"
    >
      {tree}
    </InspectorSection>
    <SourceLinks detail={detail} />
    {!detail.skill && <UseIt detail={detail} onHistory={onHistory} />}
    <Collapsible>
      <CollapsibleTrigger
        render={
          <Button
            variant="ghost"
            className="h-12 w-full justify-start rounded-none px-5 text-label font-normal"
          />
        }
      >
        <ChevronRight
          aria-hidden="true"
          className="size-3.5 [[data-panel-open]>&]:rotate-90"
        />
        Item details
        <span className="ml-auto text-caption text-subtle-foreground">
          {detail.memberships.length}{" "}
          {detail.memberships.length === 1 ? "Collection" : "Collections"} ·
          Origin
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <DetailsTab detail={detail} onHistory={onHistory} fileWorkspace />
      </CollapsibleContent>
    </Collapsible>
  </>
);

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
          <span className="text-label">Archived</span>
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
              <ActiveIcon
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
          <span className="text-caption text-subtle-foreground">
            Shown in normal browsing
          </span>
        </>
      )}
      {/* Stays through a refresh to Archived, so a conflict remains readable. */}
      <ArchiveItemDialog
        id={detail.id}
        title={detail.title}
        refreshing={refreshing}
        control={{ open: archiving, onOpenChange: setArchiving }}
      />
    </StateCard>
  );
};

const OrganizeTab = ({
  detail,
  refreshing,
}: {
  detail: ItemDetail;
  refreshing: boolean;
}) => (
  <ItemAssessment
    detail={detail}
    refreshing={refreshing}
    lifecycle={<LifecycleCard detail={detail} refreshing={refreshing} />}
  />
);

const RelationshipRow = ({
  detail,
  refreshing,
  relationship,
}: {
  detail: ItemDetail;
  refreshing: boolean;
  relationship: ItemDetail["relationships"][number];
}) => {
  const { otherItem } = relationship;
  const { location } = otherItem;
  const { pending, remove } = useRemoveRelationship(relationship);
  const label = relationshipLabel(detail.id, relationship);
  return (
    <li className="relative">
      <Link
        to="/items/$itemId"
        params={{ itemId: otherItem.id }}
        className="group/relationship flex flex-col gap-[3px] rounded-sm p-2 hover:bg-highlight focus-visible:focus-ring"
      >
        <span className="pr-16 text-caption text-subtle-foreground">
          {label}
        </span>
        <span className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 truncate text-label font-medium">
            {otherItem.title}
          </span>
          {otherItem.itemType !== null && (
            <span className="shrink-0 text-caption text-subtle-foreground">
              {otherItem.itemType}
            </span>
          )}
        </span>
        {location !== undefined && (
          <span className="flex items-center gap-1.5 text-caption text-muted-foreground">
            <SpaceSwatch path={location} className="size-1.5" />
            <ItemPath path={location} spaceOnly className="truncate" />
          </span>
        )}
      </Link>
      {detail.lifecycle !== "trashed" && (
        <button
          type="button"
          aria-label={`Remove Relationship: ${label} ${otherItem.title}`}
          disabled={refreshing || pending}
          className="absolute top-2 right-2 rounded-xs text-caption text-subtle-foreground hover:text-foreground focus-visible:focus-ring disabled:opacity-(--opacity-disabled)"
          onClick={remove}
        >
          Remove
        </button>
      )}
    </li>
  );
};

// Paper 06.1: Relationships listed by meaning, each opening the other Item.
const Relationships = ({
  detail,
  refreshing,
}: {
  detail: ItemDetail;
  refreshing: boolean;
}) => (
  <section
    aria-labelledby={`${detail.id}-relationships`}
    className="flex flex-col gap-1 border-b border-divider px-3 py-4"
  >
    <div className="flex items-center justify-between px-2 pb-1.5">
      <h3
        id={`${detail.id}-relationships`}
        className="text-caption tracking-caption text-subtle-foreground"
      >
        Relationships
      </h3>
      <AddRelationshipDialog
        detail={detail}
        refreshing={refreshing}
        trigger={{
          label: "Add Relationship",
          variant: "ghost",
          className:
            "-my-1 h-6 gap-1 px-1.5 text-caption font-normal text-muted-foreground [&_svg]:size-3",
        }}
      />
    </div>
    {detail.relationships.length === 0 ? (
      <p className="px-2 text-label text-muted-foreground">
        No Relationships yet.
      </p>
    ) : (
      <ul className="flex flex-col">
        {detail.relationships.map((relationship) => (
          <RelationshipRow
            key={`${relationship.sourceItemId}:${relationship.targetItemId}:${relationship.type}`}
            detail={detail}
            refreshing={refreshing}
            relationship={relationship}
          />
        ))}
      </ul>
    )}
    <div className="px-2 pt-2">
      <DeriveItemDialog source={detail} refreshing={refreshing} />
    </div>
  </section>
);

export const HistoryTab = ({ detail }: { detail: ItemDetail }) => (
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
  "h-12! flex-none px-0 pb-[3px]! text-label font-medium text-subtle-foreground data-active:font-semibold data-active:text-foreground";

// The read-mode Inspector (Paper 05.1 / 05.2): Details, Organize, History.
export const ItemInspector = ({
  detail,
  refreshing,
  tab,
  onTabChange,
  onClose,
  label = "Inspector",
  details,
  storedFiles,
  onAddNote,
}: {
  detail: ItemDetail;
  // Opens Edit mode, where the note is written; absent when read-only.
  onAddNote?: () => void;
  refreshing: boolean;
  tab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  onClose: () => void;
  // Edit mode names the panel and swaps in its editable Details tab.
  label?: string;
  details?: ReactNode;
  storedFiles?: ReactNode;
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
        <TabsList variant="line" className="h-12 gap-5 border-0! p-0!">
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
          className="mt-[7px] self-start text-subtle-foreground"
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
              storedFiles={storedFiles}
              onAddNote={onAddNote}
              onHistory={() => {
                onTabChange("history");
              }}
            />
          )}
        </TabsContent>
        <TabsContent value="organize">
          {detail.lifecycle === "trashed" ? (
            <Memberships detail={detail} />
          ) : (
            <>
              <OrganizeTab detail={detail} refreshing={refreshing} />
              <MembershipPanel
                itemId={detail.id}
                memberships={detail.memberships}
                refreshing={refreshing}
              />
            </>
          )}
          <Tags detail={detail} editable={detail.lifecycle !== "trashed"} />
          <Relationships detail={detail} refreshing={refreshing} />
        </TabsContent>
        <TabsContent value="history">
          <HistoryTab detail={detail} />
        </TabsContent>
      </div>
    </Tabs>
  </InspectorFrame>
);

export { TagChips };
