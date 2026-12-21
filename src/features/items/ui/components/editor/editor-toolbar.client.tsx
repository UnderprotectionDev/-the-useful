import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { useEditorState } from "@tiptap/react";
import {
  AlignJustifyIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  CodeIcon,
  Columns2Icon,
  EllipsisIcon,
  EraserIcon,
  FilePlusIcon,
  GripVerticalIcon,
  IndentDecreaseIcon,
  IndentIncreaseIcon,
  LinkIcon,
  MinusIcon,
  PilcrowIcon,
  PlusIcon,
  Redo2Icon,
  Rows2Icon,
  TableCellsMergeIcon,
  TableCellsSplitIcon,
  Trash2Icon,
  Undo2Icon,
  ZoomInIcon,
  ZoomOutIcon,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Toggle } from "@/components/ui/toggle";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { webUrl } from "@/features/items/schemas";

import { blockActions, moveBlock } from "./editor-actions";
import {
  FormatControls,
  ToolbarButton,
  ToolbarDivider,
  toolbarControl,
} from "./format-controls.client";

const minZoom = 75;
const maxZoom = 150;
const zoomLevels = [minZoom, 100, 125, maxZoom];

interface MenuAction {
  label: string;
  icon: LucideIcon;
  disabled?: boolean;
  run: () => void;
}

// Menus return focus to the editor through each command, not to the trigger.
const ToolbarMenu = ({
  label,
  trigger,
  disabled,
  items,
  align = "start",
}: {
  label: string;
  trigger: ReactNode;
  disabled: boolean;
  items: (MenuAction | "separator")[];
  align?: "start" | "end";
}) => (
  <DropdownMenu>
    <Tooltip>
      <TooltipTrigger
        render={
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={label}
                disabled={disabled}
                className="h-7 min-w-7 gap-1.5 px-2 text-sm font-normal text-muted-foreground hover:text-foreground data-popup-open:bg-highlight"
              />
            }
          />
        }
      >
        {trigger}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
    <DropdownMenuContent align={align} finalFocus={false} className="w-48">
      {items.map((item, index) =>
        item === "separator" ? (
          // oxlint-disable-next-line no-array-index-key -- static separators
          <DropdownMenuSeparator key={`separator-${index}`} />
        ) : (
          <DropdownMenuItem
            key={item.label}
            disabled={disabled || item.disabled}
            onClick={() => {
              item.run();
            }}
          >
            <item.icon aria-hidden="true" className="text-muted-foreground" />
            {item.label}
          </DropdownMenuItem>
        )
      )}
    </DropdownMenuContent>
  </DropdownMenu>
);

const ZoomMenu = ({
  zoom,
  disabled,
  onZoom,
}: {
  zoom: number;
  disabled: boolean;
  onZoom: (value: number) => void;
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger
      render={
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={`Zoom: ${zoom}%`}
          disabled={disabled}
          className="h-7 gap-2 px-2 text-[12px] leading-4 font-normal text-muted-foreground tabular-nums hover:text-foreground data-popup-open:bg-highlight"
        />
      }
    >
      {zoom}%
      <ChevronDownIcon
        aria-hidden="true"
        className="size-2.5 text-subtle-foreground"
      />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-40">
      <DropdownMenuItem
        disabled={zoom >= maxZoom}
        onClick={() => {
          onZoom(zoom + 25);
        }}
      >
        <ZoomInIcon aria-hidden="true" className="text-muted-foreground" />
        Zoom in
      </DropdownMenuItem>
      <DropdownMenuItem
        disabled={zoom <= minZoom}
        onClick={() => {
          onZoom(zoom - 25);
        }}
      >
        <ZoomOutIcon aria-hidden="true" className="text-muted-foreground" />
        Zoom out
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuRadioGroup
        value={String(zoom)}
        onValueChange={(value: string) => {
          onZoom(Number(value));
        }}
      >
        {zoomLevels.map((level) => (
          <DropdownMenuRadioItem key={level} value={String(level)}>
            {level}%
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  </DropdownMenu>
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
        <LinkIcon aria-hidden="true" className="size-3.5" />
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
  templateAction,
}: {
  editor: Editor;
  templateAction?: ReactNode;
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
      justify: active.isActive({ textAlign: "justify" }),
      undo: active.can().undo(),
      redo: active.can().redo(),
      blocks: blockActions.map(({ node }) =>
        node === undefined ? undefined : active.isActive(node)
      ),
    }),
  });
  const glyph = "text-[14px] leading-label font-sans";
  const marks = [
    {
      label: "Bold",
      glyph: <span className={`${glyph} font-heavy`}>B</span>,
      active: state.bold,
      run: () => editor.chain().focus().toggleBold().run(),
    },
    {
      label: "Italic",
      glyph: <span className={`${glyph} italic`}>I</span>,
      active: state.italic,
      run: () => editor.chain().focus().toggleItalic().run(),
    },
    {
      label: "Underline",
      glyph: <span className={`${glyph} underline`}>U</span>,
      active: state.underline,
      run: () => editor.chain().focus().toggleUnderline().run(),
    },
    {
      label: "Strike",
      glyph: <span className={`${glyph} line-through`}>S</span>,
      active: state.strike,
      run: () => editor.chain().focus().toggleStrike().run(),
    },
  ];
  const block = (label: string) => {
    const index = blockActions.findIndex((action) => action.label === label);
    const action = blockActions[index];
    if (!action) {
      throw new Error(`Unknown block action ${label}`);
    }
    return { action, active: state.blocks[index] };
  };
  const lists = ["Bullet list", "Ordered list", "Task list"].map((label) => {
    const { action, active } = block(label);
    return (
      <ToolbarButton
        key={label}
        label={label}
        icon={action.icon}
        active={active}
        disabled={disabled}
        onClick={() => {
          action.run(editor);
        }}
      />
    );
  });
  const insertBlocks = ["Quote", "Code block", "Table", "Link block"].map(
    (label): MenuAction => {
      const { action } = block(label);
      return {
        label,
        icon: action.icon,
        run: () => {
          action.run(editor);
        },
      };
    }
  );
  const insert: (MenuAction | "separator")[] = [
    {
      label: "Add paragraph",
      icon: PilcrowIcon,
      run: () => {
        const { $from, to } = editor.state.selection;
        const position = $from.depth > 0 ? $from.after(1) : to;
        editor
          .chain()
          .focus()
          .insertContentAt(position, { type: "paragraph" })
          .setTextSelection(position + 1)
          .run();
      },
    },
    ...insertBlocks,
    {
      label: "Divider",
      icon: MinusIcon,
      run: () => {
        editor.chain().focus().setHorizontalRule().run();
      },
    },
    "separator",
    { label: "Choose files", icon: FilePlusIcon, run: chooseFile },
  ];
  const blockMenu: MenuAction[] = [
    {
      label: "Move block up",
      icon: ArrowUpIcon,
      run: () => {
        moveBlock(editor, -1);
      },
    },
    {
      label: "Move block down",
      icon: ArrowDownIcon,
      run: () => {
        moveBlock(editor, 1);
      },
    },
    {
      label: "Remove block",
      icon: Trash2Icon,
      run: () => {
        const { $from, from, to } = editor.state.selection;
        const start = $from.depth > 0 ? $from.before(1) : from;
        const end = $from.depth > 0 ? $from.after(1) : to;
        editor.view.dispatch(closeHistory(editor.state.tr.delete(start, end)));
        editor.commands.focus();
      },
    },
  ];
  const more: (MenuAction | "separator")[] = [
    {
      label: "Undo",
      icon: Undo2Icon,
      disabled: !state.undo,
      run: () => {
        editor.chain().focus().undo().run();
      },
    },
    {
      label: "Redo",
      icon: Redo2Icon,
      disabled: !state.redo,
      run: () => {
        editor.chain().focus().redo().run();
      },
    },
    "separator",
    {
      label: "Indent list",
      icon: IndentIncreaseIcon,
      disabled: !state.indent,
      run: () => {
        editor.chain().focus().sinkListItem(state.listType).run();
      },
    },
    {
      label: "Outdent list",
      icon: IndentDecreaseIcon,
      disabled: !state.outdent,
      run: () => {
        editor.chain().focus().liftListItem(state.listType).run();
      },
    },
    {
      label: state.justify ? "Align left" : "Justify",
      icon: AlignJustifyIcon,
      run: () => {
        editor
          .chain()
          .focus()
          .setTextAlign(state.justify ? "left" : "justify")
          .run();
      },
    },
    {
      label: "Clear formatting",
      icon: EraserIcon,
      run: () => {
        editor.chain().focus().unsetAllMarks().unsetTextAlign().run();
      },
    },
  ];
  return (
    <TooltipProvider delay={450}>
      <fieldset aria-label="Content toolbar" className="flex min-w-0 flex-col">
        <div className="flex min-h-10 flex-wrap items-center gap-1 border-b border-divider">
          <FormatControls editor={editor} disabled={disabled} />
          <span className="grow" />
          <ZoomMenu zoom={zoom} disabled={disabled} onZoom={onZoom} />
        </div>
        <div className="flex min-h-10 flex-wrap items-center gap-0.5">
          {marks.map(({ label, glyph: mark, active, run }) => (
            <ToolbarButton
              key={label}
              label={label}
              glyph={mark}
              active={active}
              disabled={disabled}
              onClick={() => {
                run();
              }}
            />
          ))}
          <ToolbarButton
            label="Inline code"
            icon={CodeIcon}
            active={state.code}
            disabled={disabled}
            onClick={() => {
              editor.chain().focus().toggleCode().run();
            }}
          />
          <ToolbarDivider className="mx-1" />
          {lists}
          <ToolbarDivider className="mx-1" />
          <InlineLink editor={editor} disabled={disabled} active={state.link} />
          <ToolbarMenu
            label="Insert"
            disabled={disabled}
            items={insert}
            trigger={
              <>
                <PlusIcon aria-hidden="true" className="size-3.5" />
                Insert
              </>
            }
          />
          {templateAction}
          <span className="grow" />
          <ToolbarMenu
            label="Block actions"
            disabled={disabled}
            items={blockMenu}
            align="end"
            trigger={
              <GripVerticalIcon aria-hidden="true" className="size-3.5" />
            }
          />
          <ToolbarMenu
            label="More actions"
            disabled={disabled}
            items={more}
            align="end"
            trigger={<EllipsisIcon aria-hidden="true" className="size-3.5" />}
          />
        </div>
        {state.table && (
          <fieldset
            className="flex min-h-10 flex-wrap items-center gap-0.5 border-t border-divider"
            aria-label="Table tools"
          >
            <span className="mr-1 px-2 text-caption text-subtle-foreground">
              Table
            </span>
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
            <ToolbarDivider className="mx-1" />
            {(
              [
                ["Header row", () => editor.chain().focus().toggleHeaderRow()],
                ["Delete row", () => editor.chain().focus().deleteRow()],
                ["Delete column", () => editor.chain().focus().deleteColumn()],
                ["Delete table", () => editor.chain().focus().deleteTable()],
              ] as const
            ).map(([label, chain]) => (
              <Button
                key={label}
                type="button"
                size="sm"
                variant="ghost"
                disabled={disabled}
                className="h-7 px-2 text-[12px] leading-4 font-normal text-muted-foreground hover:text-foreground"
                onClick={() => {
                  chain().run();
                }}
              >
                {label}
              </Button>
            ))}
          </fieldset>
        )}
      </fieldset>
    </TooltipProvider>
  );
};
