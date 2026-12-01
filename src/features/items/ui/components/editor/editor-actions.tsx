import type { Editor } from "@tiptap/core";
import { Extension } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { ReactRenderer } from "@tiptap/react";
import { Suggestion, exitSuggestion } from "@tiptap/suggestion";
import type { SuggestionProps } from "@tiptap/suggestion";

import { Button } from "@/components/ui/button";

export const blockActions = [
  {
    label: "Text",
    run: (editor: Editor) => editor.chain().focus().setParagraph().run(),
  },
  {
    label: "Heading",
    run: (editor: Editor) =>
      editor.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    label: "Bullet list",
    run: (editor: Editor) => editor.chain().focus().toggleBulletList().run(),
  },
  {
    label: "Ordered list",
    run: (editor: Editor) => editor.chain().focus().toggleOrderedList().run(),
  },
  {
    label: "Task list",
    run: (editor: Editor) => editor.chain().focus().toggleTaskList().run(),
  },
  {
    label: "Quote",
    run: (editor: Editor) => editor.chain().focus().toggleBlockquote().run(),
  },
  {
    label: "Code block",
    run: (editor: Editor) => editor.chain().focus().toggleCodeBlock().run(),
  },
  {
    label: "Table",
    run: (editor: Editor) =>
      editor
        .chain()
        .focus()
        .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
        .run(),
  },
  {
    label: "Link block",
    run: (editor: Editor) =>
      editor
        .chain()
        .focus()
        .insertContent({ type: "linkBlock", attrs: { url: "" } })
        .run(),
  },
];

type BlockAction = (typeof blockActions)[number];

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
    className="max-h-64 overflow-auto rounded-md border bg-popover p-1 shadow-md"
    role="menu"
    aria-label="Insert block"
  >
    {items.map((item, index) => (
      <Button
        key={item.label}
        type="button"
        role="menuitem"
        aria-current={index === selected}
        variant={index === selected ? "secondary" : "ghost"}
        className="flex w-full justify-start"
        onMouseDown={(event) => {
          event.preventDefault();
        }}
        onClick={() => {
          command(item);
        }}
      >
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
    const actions: BlockAction[] = [...blockActions];
    if (chooseFile) {
      actions.push({
        label: "Image or file",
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
