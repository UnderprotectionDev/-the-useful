import type { Editor } from "@tiptap/core";
import { Extension } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { ReactRenderer } from "@tiptap/react";
import { Suggestion, exitSuggestion } from "@tiptap/suggestion";
import type { SuggestionProps } from "@tiptap/suggestion";
import {
  CodeXmlIcon,
  FilePlusIcon,
  Heading1Icon,
  Heading2Icon,
  Heading3Icon,
  Heading4Icon,
  Heading5Icon,
  Heading6Icon,
  MinusIcon,
  Link2Icon,
  ListIcon,
  ListOrderedIcon,
  ListTodoIcon,
  PilcrowIcon,
  QuoteIcon,
  TableIcon,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Link blocks are atoms, so Tiptap's textblock commands cannot convert them.
const convertLink = (editor: Editor, type: "paragraph" | "codeBlock") => {
  const { selection } = editor.state;
  if (
    !(selection instanceof NodeSelection) ||
    selection.node.type.name !== "linkBlock"
  ) {
    return false;
  }
  const url = String(selection.node.attrs.url);
  return editor
    .chain()
    .focus()
    .insertContentAt(
      { from: selection.from, to: selection.to },
      { type, ...(url ? { content: [{ type: "text", text: url }] } : {}) }
    )
    .run();
};

const toLinkBlock = (editor: Editor) => {
  const { selection } = editor.state;
  if (
    selection instanceof NodeSelection &&
    selection.node.type.name === "linkBlock"
  ) {
    return true;
  }
  const { $from, $to } = selection;
  if ($from.sameParent($to) && $from.parent.isTextblock) {
    return editor
      .chain()
      .focus()
      .insertContentAt(
        { from: $from.before(), to: $from.after() },
        {
          type: "linkBlock",
          attrs: {
            url: $from.parent.textBetween(
              0,
              $from.parent.content.size,
              "\n",
              "\n"
            ),
          },
        }
      )
      .run();
  }
  return editor
    .chain()
    .focus()
    .insertContent({ type: "linkBlock", attrs: { url: "" } })
    .run();
};

interface BlockAction {
  label: string;
  icon: LucideIcon;
  node?: string;
  run: (editor: Editor) => boolean;
}

export const blockActions: BlockAction[] = [
  {
    label: "Text",
    icon: PilcrowIcon,
    node: "paragraph",
    run: (editor: Editor) =>
      convertLink(editor, "paragraph") ||
      editor.chain().focus().setParagraph().run(),
  },
  {
    label: "Heading 2",
    icon: Heading2Icon,
    node: "heading",
    run: (editor: Editor) =>
      editor.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    label: "Bullet list",
    icon: ListIcon,
    node: "bulletList",
    run: (editor: Editor) => editor.chain().focus().toggleBulletList().run(),
  },
  {
    label: "Ordered list",
    icon: ListOrderedIcon,
    node: "orderedList",
    run: (editor: Editor) => editor.chain().focus().toggleOrderedList().run(),
  },
  {
    label: "Task list",
    icon: ListTodoIcon,
    node: "taskList",
    run: (editor: Editor) => editor.chain().focus().toggleTaskList().run(),
  },
  {
    label: "Quote",
    icon: QuoteIcon,
    node: "blockquote",
    run: (editor: Editor) => editor.chain().focus().toggleBlockquote().run(),
  },
  {
    label: "Code block",
    icon: CodeXmlIcon,
    node: "codeBlock",
    run: (editor: Editor) =>
      convertLink(editor, "codeBlock") ||
      editor.chain().focus().toggleCodeBlock().run(),
  },
  {
    label: "Table",
    icon: TableIcon,
    run: (editor: Editor) =>
      editor
        .chain()
        .focus()
        .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
        .run(),
  },
  {
    label: "Link block",
    icon: Link2Icon,
    node: "linkBlock",
    run: toLinkBlock,
  },
];

const Menu = ({
  items,
  selected,
  command,
}: {
  items: BlockAction[];
  selected: number;
  command: (item: BlockAction) => void;
}) => (
  <div
    className="max-h-64 w-48 overflow-auto rounded-md bg-popover p-1.5 shadow-menu"
    role="menu"
    aria-label="Insert block"
  >
    {items.map((item, index) => (
      <Button
        key={item.label}
        type="button"
        role="menuitem"
        aria-current={index === selected}
        variant="ghost"
        className={cn(
          "flex min-h-8 w-full justify-start gap-2 rounded-sm px-3 text-label hover:bg-highlight",
          index === selected && "bg-highlight"
        )}
        onMouseDown={(event) => {
          event.preventDefault();
        }}
        onClick={() => {
          command(item);
        }}
      >
        <item.icon
          aria-hidden="true"
          className="size-4 text-muted-foreground"
        />
        {item.label}
      </Button>
    ))}
  </div>
);

export const SlashMenu = Extension.create<{ chooseFile: (() => void) | null }>({
  name: "slashMenu",
  addOptions() {
    return { chooseFile: null };
  },
  addProseMirrorPlugins() {
    const { chooseFile } = this.options;
    const actions: BlockAction[] = [
      ...blockActions,
      ...(
        [
          [1, Heading1Icon],
          [3, Heading3Icon],
          [4, Heading4Icon],
          [5, Heading5Icon],
          [6, Heading6Icon],
        ] as const
      ).map(([level, icon]) => ({
        label: `Heading ${level}`,
        icon,
        run: (editor: Editor) =>
          editor.chain().focus().setHeading({ level }).run(),
      })),
      {
        label: "Divider",
        icon: MinusIcon,
        run: (editor: Editor) =>
          editor.chain().focus().setHorizontalRule().run(),
      },
    ];
    if (chooseFile) {
      actions.push({
        label: "Image or file",
        icon: FilePlusIcon,
        run: () => {
          chooseFile();
          return true;
        },
      });
    }
    return [
      Suggestion<BlockAction, BlockAction>({
        editor: this.editor,
        char: "/",
        allow: ({ editor }) => !editor.isActive("codeBlock"),
        items: ({ query }) =>
          actions.filter(({ label }) =>
            label.toLowerCase().includes(query.toLowerCase())
          ),
        command: ({ editor, range, props }) => {
          editor.chain().focus().deleteRange(range).run();
          props.run(editor);
        },
        render: () => {
          let renderer: ReactRenderer | undefined;
          let unmount: (() => void) | undefined;
          let selected = 0;
          let current: SuggestionProps<BlockAction, BlockAction> | undefined;
          const update = (props: SuggestionProps<BlockAction, BlockAction>) => {
            current = props;
            const menuProps = {
              items: props.items,
              selected,
              command: props.command,
            };
            if (renderer) {
              renderer.updateProps(menuProps);
            } else {
              renderer = new ReactRenderer(Menu, {
                editor: props.editor,
                props: menuProps,
                className: "z-50",
              });
              const container = props.editor.view.dom.parentElement;
              if (renderer.element instanceof HTMLElement && container) {
                container.append(renderer.element);
                unmount = props.mount(renderer.element);
              }
            }
          };
          return {
            onStart: update,
            onUpdate: (props) => {
              selected = 0;
              update(props);
            },
            onKeyDown: ({ event, view }) => {
              if (event.key === "Escape") {
                event.stopPropagation();
                exitSuggestion(view);
                view.focus();
                return true;
              }
              if (current === undefined || current.items.length === 0) {
                return false;
              }
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                selected =
                  (selected +
                    current.items.length +
                    (event.key === "ArrowDown" ? 1 : -1)) %
                  current.items.length;
                update(current);
                return true;
              }
              if (event.key === "Enter") {
                const item = current.items[selected];
                if (item) {
                  current.command(item);
                }
                return true;
              }
              return false;
            },
            onExit: () => {
              unmount?.();
              unmount = undefined;
              renderer?.destroy();
              renderer?.element.remove();
              renderer = undefined;
              selected = 0;
              current = undefined;
            },
          };
        },
      }),
    ];
  },
});

export const moveBlock = (editor: Editor, direction: -1 | 1) => {
  const { doc, selection } = editor.state;
  const index = selection.$from.index(0);
  const target = index + direction;
  if (target < 0 || target >= doc.childCount || index >= doc.childCount) {
    return;
  }
  const first = Math.min(index, target);
  const start = Array.from(
    { length: first },
    (_, i) => doc.child(i).nodeSize
  ).reduce((total, size) => total + size, 0);
  const a = doc.child(first);
  const b = doc.child(first + 1);
  const transaction = editor.state.tr.replaceWith(
    start,
    start + a.nodeSize + b.nodeSize,
    [b, a]
  );
  const position = direction === -1 ? start : start + b.nodeSize;
  transaction.setSelection(
    selection instanceof NodeSelection
      ? NodeSelection.create(transaction.doc, position)
      : TextSelection.near(transaction.doc.resolve(position + 1))
  );
  editor.view.dispatch(closeHistory(transaction));
  editor.commands.focus();
};
