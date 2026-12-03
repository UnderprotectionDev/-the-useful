import { closeHistory } from "@tiptap/pm/history";
import { NodeViewContent, NodeViewWrapper } from "@tiptap/react";
import type { NodeViewProps } from "@tiptap/react";
import { FileIcon, Trash2Icon } from "lucide-react";
import { useId } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { CaptureImagePreview } from "./draft-image";

const attribute = (props: NodeViewProps, name: string) => {
  const value: unknown = props.node.attrs[name];
  return typeof value === "string" ? value : "";
};

const fileSize = (bytes: number) => {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const unit = bytes < 1024 * 1024 ? "KiB" : "MiB";
  const size = bytes / (unit === "KiB" ? 1024 : 1024 * 1024);
  return `${new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(size)} ${unit}`;
};

const AttributeField = ({
  props,
  name,
  label,
}: {
  props: NodeViewProps;
  name: string;
  label: string;
}) => {
  const id = useId();
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Input
        id={id}
        list={name === "language" ? `${id}-languages` : undefined}
        value={attribute(props, name)}
        disabled={!props.editor.isEditable}
        onChange={(event) => {
          props.updateAttributes({
            [name]: event.target.value || (name === "url" ? "" : null),
          });
        }}
      />
      {name === "language" && (
        <datalist id={`${id}-languages`}>
          {[
            "Plain text",
            "Bash",
            "CSS",
            "Diff",
            "HTML",
            "JavaScript",
            "JSON",
            "JSX",
            "Markdown",
            "Python",
            "SQL",
            "TSX",
            "TypeScript",
            "YAML",
          ].map((language) => (
            <option key={language} value={language}>
              {language}
            </option>
          ))}
        </datalist>
      )}
    </div>
  );
};

const RemoveNode = ({ props }: { props: NodeViewProps }) => (
  <Button
    type="button"
    variant="ghost"
    size="icon-sm"
    disabled={!props.editor.isEditable}
    aria-label="Remove block"
    onClick={() => {
      const pos = props.getPos();
      if (pos !== undefined && props.editor.isEditable) {
        props.editor.view.dispatch(
          closeHistory(
            props.editor.state.tr.delete(pos, pos + props.node.nodeSize)
          )
        );
      }
    }}
  >
    <Trash2Icon />
  </Button>
);

export const CodeNodeView = (props: NodeViewProps) => (
  <NodeViewWrapper className="space-y-2 rounded-md border p-3">
    <div contentEditable={false} className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">Code</span>
        <RemoveNode props={props} />
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <AttributeField props={props} name="language" label="Language" />
        <AttributeField props={props} name="filename" label="Filename" />
      </div>
      <AttributeField props={props} name="usage" label="Usage" />
    </div>
    <NodeViewContent<"pre">
      as="pre"
      className="overflow-x-auto rounded bg-muted p-3 font-mono text-sm"
    />
  </NodeViewWrapper>
);

export const LinkNodeView = (props: NodeViewProps) => (
  <NodeViewWrapper
    contentEditable={false}
    className="flex items-end gap-2 rounded-md border p-3"
  >
    <div className="min-w-0 flex-1">
      <AttributeField props={props} name="url" label="Link URL" />
    </div>
    <RemoveNode props={props} />
  </NodeViewWrapper>
);

export const AssetNodeView = ({
  props,
  file,
}: {
  props: NodeViewProps;
  file?: File;
}) => {
  const filename = attribute(props, "filename");
  const size: unknown = props.node.attrs.size;
  return (
    <NodeViewWrapper
      contentEditable={false}
      className="space-y-2 rounded-md border p-3"
    >
      <div className="flex items-center gap-2">
        <FileIcon aria-hidden="true" className="size-4" />
        <div className="min-w-0 flex-1">
          <p className="font-medium wrap-break-word">{filename}</p>
          <p className="text-xs text-muted-foreground">
            {typeof size === "number" ? fileSize(size) : ""}
          </p>
        </div>
        <RemoveNode props={props} />
      </div>
      {props.node.type.name === "image" && (
        <>
          {file ? (
            <CaptureImagePreview file={file} alt={attribute(props, "alt")} />
          ) : (
            <img
              src={`/api/assets/${attribute(props, "assetId")}?view=inline`}
              alt={attribute(props, "alt") || filename}
              className="max-h-64 max-w-full"
            />
          )}
          <AttributeField props={props} name="alt" label="Alt text" />
        </>
      )}
      {props.node.type.name === "file" && (
        <p className="text-xs text-muted-foreground">
          Preview unavailable. Original file will be retained.
        </p>
      )}
      <AttributeField props={props} name="relativePath" label="Relative path" />
    </NodeViewWrapper>
  );
};
