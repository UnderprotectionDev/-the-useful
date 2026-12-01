import type { Ref } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { classifyText } from "./capture-draft";
import type { DraftContent } from "./capture-draft";

const labels = { link: "URL", code: "Code", text: "Text" };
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
  return (
    <div className="space-y-2 rounded-lg border p-3">
      {"file" in content ? (
        <>
          <p className="font-medium break-all">{content.file.name}</p>
          <p className="text-muted-foreground">{content.file.size} bytes</p>
          <Label htmlFor={id}>Relative path {number}</Label>
          <Input
            id={id}
            disabled={disabled}
            value={content.relativePath ?? ""}
            onChange={(event) => {
              onChange({
                ...content,
                relativePath: event.target.value || undefined,
              });
            }}
          />
        </>
      ) : (
        <>
          <Label htmlFor={id}>
            {index === 0 ? "Content" : `Content ${number}`}
          </Label>
          <Textarea
            id={id}
            ref={firstRef}
            disabled={disabled}
            className="max-h-48 overflow-y-auto"
            value={"url" in content ? content.url : content.text}
            onChange={(event) => {
              const { value } = event.target;
              if (content.automatic === true) {
                const classified = classifyText(value);
                const next =
                  classified.kind === "code" && content.kind === "code"
                    ? { ...content, text: value }
                    : { ...classified, draftId: id, automatic: true };
                onChange(next);
              } else {
                onChange(
                  "url" in content
                    ? { ...content, url: value }
                    : { ...content, text: value }
                );
              }
            }}
          />
          <p className="text-muted-foreground">{labels[content.kind]}</p>
          {content.kind === "code" && (
            <div className="space-y-2">
              {codeFields.map(([key, label]) => (
                <div key={key} className="space-y-1">
                  <Label htmlFor={`${id}-${key}`}>
                    {label} {number}
                  </Label>
                  <Input
                    id={`${id}-${key}`}
                    disabled={disabled}
                    value={content[key] ?? ""}
                    onChange={(event) => {
                      onChange({
                        ...content,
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
      <Button
        type="button"
        variant="outline"
        disabled={disabled}
        onClick={onRemove}
      >
        {"file" in content ? "Remove file" : "Remove content"} {number}
      </Button>
    </div>
  );
};
