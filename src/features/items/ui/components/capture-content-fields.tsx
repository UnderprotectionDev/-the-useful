import {
  CodeXmlIcon,
  FileIcon,
  ImageIcon,
  LinkIcon,
  TextIcon,
  Trash2Icon,
} from "lucide-react";
import type { Ref } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { classifyText } from "@/features/items/ui/forms/capture-draft";
import type { DraftContent } from "@/features/items/ui/forms/capture-draft";

import { CaptureImagePreview } from "./capture-image-preview";

// One descriptor per Content kind keeps its label, icon and placeholder together.
const kinds = {
  text: {
    label: "Text",
    icon: TextIcon,
    placeholder: "Paste or write something useful…",
  },
  code: {
    label: "Code",
    icon: CodeXmlIcon,
    placeholder: "Paste or write code…",
  },
  link: { label: "URL", icon: LinkIcon, placeholder: "https://…" },
  image: { label: "Image", icon: ImageIcon },
  file: { label: "File", icon: FileIcon },
};
const codePlaceholders = {
  language: "e.g. TypeScript",
  filename: "e.g. example.ts",
  usage: "Where or how to use this code",
};
const fileSize = (bytes: number) => {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const unit = bytes < 1024 * 1024 ? "KiB" : "MiB";
  const size = bytes / (unit === "KiB" ? 1024 : 1024 * 1024);
  return `${new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(size)} ${unit}`;
};
const codeFields = [
  ["language", "Language"],
  ["filename", "Filename"],
  ["usage", "Usage"],
] as const;

export const CaptureContentFields = ({
  content,
  index,
  disabled,
  firstRef,
  onChange,
  onRemove,
}: {
  content: DraftContent;
  index: number;
  disabled: boolean;
  firstRef: Ref<HTMLTextAreaElement> | undefined;
  onChange: (next: DraftContent) => void;
  onRemove: () => void;
}) => {
  const id = content.draftId;
  const number = index + 1;
  const textKinds = ["text", "code", "link"] as const;
  const Icon = kinds[content.kind].icon;
  const removeLabel = `${"file" in content ? "Remove file" : "Remove content"} ${number}`;
  return (
    <div className="space-y-3 rounded-xl border bg-card p-3">
      <div className="flex min-w-0 items-center gap-2">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-primary">
          <Icon aria-hidden="true" className="size-4" />
        </span>
        {"file" in content ? (
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium" title={content.file.name}>
              {content.file.name}
            </p>
            <p className="text-xs text-muted-foreground">
              {kinds[content.kind].label} · {fileSize(content.file.size)}
            </p>
          </div>
        ) : (
          <>
            <Label htmlFor={id} className="flex-1">
              {index === 0 ? "Content" : `Content ${number}`}
            </Label>
            <Label htmlFor={`${id}-kind`} className="sr-only">
              Content kind {number}
            </Label>
            <NativeSelect
              id={`${id}-kind`}
              size="sm"
              value={content.kind}
              disabled={disabled}
              onChange={(event) => {
                const kind = textKinds.find(
                  (entry) => entry === event.target.value
                );
                if (kind === undefined || kind === content.kind) {
                  return;
                }
                const value = "url" in content ? content.url : content.text;
                onChange(
                  kind === "link"
                    ? { kind, url: value, draftId: id, automatic: false }
                    : { kind, text: value, draftId: id, automatic: false }
                );
              }}
            >
              {textKinds.map((kind) => (
                <NativeSelectOption key={kind} value={kind}>
                  {kinds[kind].label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="text-muted-foreground hover:text-destructive"
          aria-label={removeLabel}
          title={removeLabel}
          disabled={disabled}
          onClick={onRemove}
        >
          <Trash2Icon aria-hidden="true" />
        </Button>
      </div>
      {"file" in content ? (
        <>
          {content.kind === "image" && (
            <CaptureImagePreview file={content.file} />
          )}
          <div className="space-y-1.5">
            <Label htmlFor={id} className="text-xs text-muted-foreground">
              Relative path {number}
            </Label>
            <Input
              id={id}
              className="font-mono text-xs"
              placeholder="Optional · e.g. images/example.png"
              disabled={disabled}
              value={content.relativePath ?? ""}
              onChange={(event) => {
                onChange({
                  ...content,
                  relativePath: event.target.value || undefined,
                });
              }}
            />
          </div>
        </>
      ) : (
        <>
          <Textarea
            id={id}
            ref={firstRef}
            disabled={disabled}
            className={
              content.kind === "code"
                ? "max-h-48 min-h-24 overflow-y-auto font-mono"
                : "max-h-48 overflow-y-auto"
            }
            placeholder={kinds[content.kind].placeholder}
            value={"url" in content ? content.url : content.text}
            onChange={(event) => {
              const { value } = event.target;
              if (content.automatic === true && content.kind !== "code") {
                const classified = classifyText(value);
                onChange({ ...classified, draftId: id, automatic: true });
              } else {
                onChange(
                  "url" in content
                    ? { ...content, url: value }
                    : { ...content, text: value }
                );
              }
            }}
          />
          {content.kind === "code" && (
            <div className="grid gap-2 sm:grid-cols-2">
              {codeFields.map(([key, label]) => (
                <div
                  key={key}
                  className={
                    key === "usage"
                      ? "space-y-1.5 sm:col-span-2"
                      : "space-y-1.5"
                  }
                >
                  <Label
                    htmlFor={`${id}-${key}`}
                    className="text-xs text-muted-foreground"
                  >
                    {label} {number}
                  </Label>
                  <Input
                    id={`${id}-${key}`}
                    disabled={disabled}
                    placeholder={codePlaceholders[key]}
                    value={content[key] ?? ""}
                    onChange={(event) => {
                      onChange({
                        ...content,
                        automatic: false,
                        [key]: event.target.value || undefined,
                      });
                    }}
                  />
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
