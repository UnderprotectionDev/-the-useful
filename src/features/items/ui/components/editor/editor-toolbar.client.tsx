import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { useEditorState } from "@tiptap/react";
import {
  ArrowDownIcon,
  EraserIcon,
  IndentIncreaseIcon,
  IndentDecreaseIcon,
  MinusIcon,
  UnderlineIcon,
  Columns2Icon,
  Rows2Icon,
  TableCellsMergeIcon,
  TableCellsSplitIcon,
  ArrowUpIcon,
  BoldIcon,
  CodeIcon,
  FilePlusIcon,
  ItalicIcon,
  LinkIcon,
  PlusIcon,
  Redo2Icon,
  StrikethroughIcon,
  Trash2Icon,
  Undo2Icon,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Toggle } from "@/components/ui/toggle";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { webUrl } from "@/features/items/schemas";

import { blockActions, moveBlock } from "./editor-actions";
import { FormatControls } from "./format-controls.client";

const toolbarControl =
  "size-7 rounded-sm px-0 text-muted-foreground aria-pressed:text-foreground";

// Formatting state uses the shadcn Toggle (aria-pressed); one-shot actions
// stay plain buttons.
const ToolbarButton = ({
  label,
  icon: Icon,
  active,
  disabled,
  onClick,
}: {
  label: string;
  icon: LucideIcon;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) => (
  <Tooltip>
    <TooltipTrigger
      render={
        active === undefined ? (
          <Button
            aria-label={label}
            className={toolbarControl}
            disabled={disabled}
            size="icon-sm"
            type="button"
            variant="ghost"
            onClick={onClick}
          />
        ) : (
          <Toggle
            aria-label={label}
            className={toolbarControl}
            disabled={disabled}
            pressed={active}
            size="sm"
            onPressedChange={onClick}
          />
        )
      }
    >
      <Icon aria-hidden="true" className="size-4" />
    </TooltipTrigger>
    <TooltipContent>{label}</TooltipContent>
  </Tooltip>
);

const ToolbarGroup = ({ children }: { children: ReactNode }) => (
  <div className="flex shrink-0 items-center gap-0.5">{children}</div>
);

const InlineLink = ({
  editor,
  disabled,
  active,
}: {
  editor: Editor;
  disabled: boolean;
  active: boolean;
}) => {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const apply = () => {
    if (webUrl.safeParse(url).success) {
      editor.chain().focus().setLink({ href: url }).run();
    } else if (url === "") {
      editor.chain().focus().unsetLink().run();
    } else {
      return;
    }
    setOpen(false);
  };
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) {
          const { href } = editor.getAttributes("link");
          setUrl(typeof href === "string" ? href : "");
        }
        setOpen(next);
      }}
    >
      <PopoverTrigger
        render={
          <Toggle
            size="sm"
            aria-label="Inline link"
            title="Inline link"
            pressed={active}
            disabled={disabled}
            className={toolbarControl}
          />
        }
      >
        <LinkIcon aria-hidden="true" className="size-4" />
      </PopoverTrigger>
      <PopoverContent align="start" finalFocus={false}>
        <PopoverTitle>Inline link</PopoverTitle>
        <div className="flex items-center gap-1.5">
          <Input
            aria-label="Inline link URL"
            placeholder="https://…"
            value={url}
            onChange={(event) => {
              setUrl(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                apply();
              }
            }}
          />
          <Button size="sm" type="button" onClick={apply}>
            Apply
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
};

export const EditorToolbar = ({
  editor,
  chooseFile,
  disabled,
  zoom,
  onZoom,
}: {
  editor: Editor;
  zoom: number;
  onZoom: (value: number) => void;
  chooseFile: () => void;
  disabled: boolean;
}) => {
  const state = useEditorState({
    editor,
    selector: ({ editor: active }) => ({
      bold: active.isActive("bold"),
      italic: active.isActive("italic"),
      strike: active.isActive("strike"),
      underline: active.isActive("underline"),
      table: active.isActive("table"),
      listType: active.isActive("taskItem") ? "taskItem" : "listItem",
      indent: active
        .can()
        .sinkListItem(active.isActive("taskItem") ? "taskItem" : "listItem"),
      outdent: active
        .can()
        .liftListItem(active.isActive("taskItem") ? "taskItem" : "listItem"),
      merge: active.can().mergeCells(),
      split: active.can().splitCell(),
      code: active.isActive("code"),
      link: active.isActive("link"),
      undo: active.can().undo(),
      redo: active.can().redo(),
      blocks: blockActions.map(({ node }) =>
        node === undefined ? undefined : active.isActive(node)
      ),
    }),
  });
  const marks = [
    {
      label: "Bold",
      icon: BoldIcon,
      active: state.bold,
      run: () => editor.chain().focus().toggleBold().run(),
    },
    {
      label: "Italic",
      icon: ItalicIcon,
      active: state.italic,
      run: () => editor.chain().focus().toggleItalic().run(),
    },
    {
      label: "Underline",
      icon: UnderlineIcon,
      active: state.underline,
      run: () => editor.chain().focus().toggleUnderline().run(),
    },
    {
      label: "Strike",
      icon: StrikethroughIcon,
      active: state.strike,
      run: () => editor.chain().focus().toggleStrike().run(),
    },
    {
      label: "Inline code",
      icon: CodeIcon,
      active: state.code,
      run: () => editor.chain().focus().toggleCode().run(),
    },
  ];
  const blocks = blockActions.map(({ label, icon, run }, index) => (
    <ToolbarButton
      key={label}
      label={label}
      icon={icon}
      active={state.blocks[index]}
      disabled={disabled}
      onClick={() => {
        run(editor);
      }}
    />
  ));
  return (
    <TooltipProvider delay={450}>
      <fieldset
        aria-label="Content toolbar"
        className="min-w-0 space-y-1.5 rounded-t-md border-b bg-muted/20 px-3 py-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
          <FormatControls editor={editor} disabled={disabled} />
          <div className="flex shrink-0 items-center gap-0.5 text-muted-foreground">
            <ToolbarButton
              label="Zoom out"
              icon={MinusIcon}
              disabled={disabled || zoom <= 75}
              onClick={() => {
                onZoom(zoom - 25);
              }}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`${zoom}% — Reset zoom`}
              disabled={disabled}
              onClick={() => {
                onZoom(100);
              }}
              className="min-w-12 px-1 tabular-nums"
            >
              {zoom}%
            </Button>
            <ToolbarButton
              label="Zoom in"
              icon={PlusIcon}
              disabled={disabled || zoom >= 150}
              onClick={() => {
                onZoom(zoom + 25);
              }}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
          <ToolbarGroup>
            <ToolbarButton
              label="Undo"
              icon={Undo2Icon}
              disabled={disabled || !state.undo}
              onClick={() => {
                editor.chain().focus().undo().run();
              }}
            />
            <ToolbarButton
              label="Redo"
              icon={Redo2Icon}
              disabled={disabled || !state.redo}
              onClick={() => {
                editor.chain().focus().redo().run();
              }}
            />
          </ToolbarGroup>
          <Separator orientation="vertical" className="h-5" />
          <ToolbarGroup>
            {marks.map(({ label, icon, active, run }) => (
              <ToolbarButton
                key={label}
                label={label}
                icon={icon}
                active={active}
                disabled={disabled}
                onClick={() => {
                  run();
                }}
              />
            ))}
            <InlineLink
              editor={editor}
              disabled={disabled}
              active={state.link}
            />
            <ToolbarButton
              label="Clear formatting"
              icon={EraserIcon}
              disabled={disabled}
              onClick={() => {
                editor.chain().focus().unsetAllMarks().unsetTextAlign().run();
              }}
            />
          </ToolbarGroup>
          <Separator orientation="vertical" className="h-5" />
          <ToolbarGroup>
            {blocks.slice(2, 5)}
            <ToolbarButton
              label="Indent list"
              icon={IndentIncreaseIcon}
              disabled={disabled || !state.indent}
              onClick={() => {
                editor.chain().focus().sinkListItem(state.listType).run();
              }}
            />
            <ToolbarButton
              label="Outdent list"
              icon={IndentDecreaseIcon}
              disabled={disabled || !state.outdent}
              onClick={() => {
                editor.chain().focus().liftListItem(state.listType).run();
              }}
            />
          </ToolbarGroup>
          <Separator orientation="vertical" className="h-5" />
          <ToolbarGroup>
            {blocks.slice(5)}
            <ToolbarButton
              label="Divider"
              icon={MinusIcon}
              disabled={disabled}
              onClick={() => {
                editor.chain().focus().setHorizontalRule().run();
              }}
            />
          </ToolbarGroup>
          <Separator orientation="vertical" className="h-5" />
          <ToolbarGroup>
            <ToolbarButton
              label="Add paragraph"
              icon={PlusIcon}
              disabled={disabled}
              onClick={() => {
                const { $from, to } = editor.state.selection;
                const position = $from.depth > 0 ? $from.after(1) : to;
                editor
                  .chain()
                  .focus()
                  .insertContentAt(position, { type: "paragraph" })
                  .setTextSelection(position + 1)
                  .run();
              }}
            />
            <Button
              variant="ghost"
              size="sm"
              type="button"
              disabled={disabled}
              onClick={chooseFile}
            >
              <FilePlusIcon aria-hidden="true" />
              Choose files
            </Button>
          </ToolbarGroup>
          <Separator orientation="vertical" className="h-5" />
          <ToolbarGroup>
            <ToolbarButton
              label="Move block up"
              icon={ArrowUpIcon}
              disabled={disabled}
              onClick={() => {
                moveBlock(editor, -1);
              }}
            />
            <ToolbarButton
              label="Move block down"
              icon={ArrowDownIcon}
              disabled={disabled}
              onClick={() => {
                moveBlock(editor, 1);
              }}
            />
            <ToolbarButton
              label="Remove block"
              icon={Trash2Icon}
              disabled={disabled}
              onClick={() => {
                const { $from, from, to } = editor.state.selection;
                const start = $from.depth > 0 ? $from.before(1) : from;
                const end = $from.depth > 0 ? $from.after(1) : to;
                editor.view.dispatch(
                  closeHistory(editor.state.tr.delete(start, end))
                );
                editor.commands.focus();
              }}
            />
          </ToolbarGroup>
        </div>
        {state.table && (
          <div
            className="flex flex-wrap items-center gap-1.5 border-t pt-1.5 text-xs text-muted-foreground"
            aria-label="Table tools"
          >
            <span className="mr-1 font-medium">Table</span>
            <ToolbarButton
              label="Add row after"
              icon={Rows2Icon}
              disabled={disabled}
              onClick={() => {
                editor.chain().focus().addRowAfter().run();
              }}
            />
            <ToolbarButton
              label="Add column after"
              icon={Columns2Icon}
              disabled={disabled}
              onClick={() => {
                editor.chain().focus().addColumnAfter().run();
              }}
            />
            <Button
              type="button"
              size="xs"
              variant="ghost"
              disabled={disabled}
              onClick={() => {
                editor.chain().focus().deleteRow().run();
              }}
            >
              Delete row
            </Button>
            <Button
              type="button"
              size="xs"
              variant="ghost"
              disabled={disabled}
              onClick={() => {
                editor.chain().focus().deleteColumn().run();
              }}
            >
              Delete column
            </Button>
            <ToolbarButton
              label="Merge cells"
              icon={TableCellsMergeIcon}
              disabled={disabled || !state.merge}
              onClick={() => {
                editor.chain().focus().mergeCells().run();
              }}
            />
            <ToolbarButton
              label="Split cell"
              icon={TableCellsSplitIcon}
              disabled={disabled || !state.split}
              onClick={() => {
                editor.chain().focus().splitCell().run();
              }}
            />
            <Button
              type="button"
              size="xs"
              variant="ghost"
              disabled={disabled}
              onClick={() => {
                editor.chain().focus().toggleHeaderRow().run();
              }}
            >
              Header row
            </Button>
            <Button
              type="button"
              size="xs"
              variant="ghost"
              disabled={disabled}
              onClick={() => {
                editor.chain().focus().deleteTable().run();
              }}
            >
              Delete table
            </Button>
          </div>
        )}
      </fieldset>
    </TooltipProvider>
  );
};
