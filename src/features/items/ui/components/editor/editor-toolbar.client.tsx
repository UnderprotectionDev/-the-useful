import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { useEditorState } from "@tiptap/react";
import {
  ArrowDownIcon,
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
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { blockActions, moveBlock } from "./editor-actions";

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
        <Button
          aria-label={label}
          aria-pressed={active}
          className="rounded-md text-muted-foreground aria-pressed:text-foreground"
          disabled={disabled}
          size="icon-sm"
          type="button"
          variant={active === true ? "secondary" : "ghost"}
          onClick={onClick}
        />
      }
    >
      <Icon aria-hidden="true" className="size-4" />
    </TooltipTrigger>
    <TooltipContent>{label}</TooltipContent>
  </Tooltip>
);

const ToolbarGroup = ({ children }: { children: ReactNode }) => (
  <div className="flex shrink-0 items-center gap-0.5 border-r pr-1.5 last:border-r-0 last:pr-0">
    {children}
  </div>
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
    if (/^https?:\/\//u.test(url)) {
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
          <Button
            type="button"
            size="icon-sm"
            aria-label="Inline link"
            title="Inline link"
            aria-pressed={active}
            variant={active ? "secondary" : "ghost"}
            disabled={disabled}
            className="rounded-md text-muted-foreground aria-pressed:text-foreground"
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
}: {
  editor: Editor;
  chooseFile: () => void;
  disabled: boolean;
}) => {
  const state = useEditorState({
    editor,
    selector: ({ editor: active }) => ({
      bold: active.isActive("bold"),
      italic: active.isActive("italic"),
      strike: active.isActive("strike"),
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
        className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 rounded-t-lg border-b bg-muted/25 px-2 py-1.5"
      >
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
        <ToolbarGroup>{blocks.slice(0, 2)}</ToolbarGroup>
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
          <InlineLink editor={editor} disabled={disabled} active={state.link} />
        </ToolbarGroup>
        <ToolbarGroup>{blocks.slice(2, 5)}</ToolbarGroup>
        <ToolbarGroup>{blocks.slice(5)}</ToolbarGroup>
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
          <ToolbarButton
            label="Choose file"
            icon={FilePlusIcon}
            disabled={disabled}
            onClick={chooseFile}
          />
        </ToolbarGroup>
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
      </fieldset>
    </TooltipProvider>
  );
};
