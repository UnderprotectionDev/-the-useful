import type { Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import type { Transaction } from "@tiptap/pm/state";
import { XIcon } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

export interface RemovedBlock {
  // ProseMirror JSON.
  json: unknown;
  // Its place among the top-level blocks.
  index: number;
  assetId: string;
  file?: File;
}

interface Removal {
  title: string;
  description?: string;
  undoLabel: string;
  handleUndo: () => void;
}

const assetBlocks = (doc: Node) => {
  const blocks = new Map<string, { node: Node; index: number }>();
  doc.descendants((node, pos) => {
    if (node.type.name === "image" || node.type.name === "file") {
      blocks.set(String(node.attrs.assetId), {
        node,
        index: doc.resolve(pos).index(0),
      });
    }
  });
  return blocks;
};

// Puts blocks back in the order given, each at its place among the top-level
// blocks at that moment. A removal that was never saved can still be there.
export const insertBlocks = (
  editor: Editor,
  removed: { node: Node; index: number }[]
) => {
  const present = assetBlocks(editor.state.doc);
  const blocks = removed.filter(
    ({ node }) => !present.has(String(node.attrs.assetId))
  );
  if (blocks.length === 0) {
    return;
  }
  const { tr } = editor.state;
  const only = tr.doc.childCount === 1 ? tr.doc.firstChild : null;
  let place = 0;
  if (only?.type.name === "paragraph" && only.content.size === 0) {
    // Removing every block left an empty line, which gives way again.
    tr.replaceWith(
      0,
      tr.doc.content.size,
      [...blocks]
        // oxlint-disable-next-line unicorn/no-array-sort -- Sorting a fresh copy; toSorted needs ES2023 lib.
        .sort((left, right) => left.index - right.index)
        .map(({ node }) => node)
    );
  } else {
    for (const { node, index } of blocks) {
      place = 0;
      for (let at = 0; at < Math.min(index, tr.doc.childCount); at += 1) {
        place += tr.doc.child(at).nodeSize;
      }
      tr.insert(place, node);
    }
  }
  if (!(tr.selection instanceof TextSelection)) {
    tr.setSelection(NodeSelection.create(tr.doc, place));
  }
  editor.view.dispatch(tr.scrollIntoView());
  editor.commands.focus();
};

const describe = (blocks: { node: Node }[]) => {
  const [first] = blocks;
  if (first === undefined || blocks.length > 1) {
    const images = blocks.every(({ node }) => node.type.name === "image");
    return {
      title: `${blocks.length} ${images ? "images" : "files"} removed`,
      undoLabel: `Undo removing ${images ? "images" : "files"}`,
    };
  }
  const kind = first.node.type.name === "image" ? "Image" : "File";
  return {
    title: `${kind} removed`,
    description: String(first.node.attrs.filename),
    undoLabel: `Undo removing ${kind.toLowerCase()}`,
  };
};

// Removing an image or file says so and offers Undo until the block is back.
// Further removals join the same notice, so Undo returns them all.
// With `restoreSaved` the removal is autosaved: a toast says so, and its Undo
// also works after the editor has closed. A draft shows it in the editor,
// because toasts stay behind the draft's dialog.
export const useRemovalNotice = ({
  fileFor,
  restoreSaved,
}: {
  fileFor: (assetId: string) => File | undefined;
  restoreSaved?: (blocks: RemovedBlock[]) => void;
}) => {
  const [inline, setInline] = useState<Removal | null>(null);
  const shown = useRef<{
    toastId?: string;
    blocks: { id: string; node: Node; index: number }[];
  } | null>(null);
  const close = () => {
    const toastId = shown.current?.toastId;
    shown.current = null;
    setInline(null);
    if (toastId !== undefined) {
      toast.close(toastId);
    }
  };
  const noticeRemoval = ({
    editor,
    transaction,
  }: {
    editor: Editor;
    transaction: Transaction;
  }) => {
    if (!transaction.docChanged) {
      return;
    }
    const after = assetBlocks(transaction.doc);
    const known = shown.current?.blocks ?? [];
    const missing = known.filter(({ id }) => !after.has(id));
    // Undo and a replaced document already say what happened.
    const quiet =
      transaction.getMeta("history$") !== undefined ||
      transaction.getMeta("preventUpdate") === true;
    const removed = quiet
      ? []
      : [...assetBlocks(transaction.before)]
          .filter(([id]) => !after.has(id))
          .map(([id, block]) => ({ id, ...block }));
    if (removed.length === 0 && missing.length === known.length) {
      return;
    }
    close();
    // The newest removal goes back first, so every place still holds.
    const blocks = [...removed, ...missing];
    if (blocks.length === 0) {
      return;
    }
    let undone = false;
    const removal: Removal = {
      ...describe(blocks),
      handleUndo: () => {
        // A second press can arrive before the notice has gone.
        if (undone) {
          return;
        }
        undone = true;
        close();
        if (!editor.isDestroyed) {
          insertBlocks(editor, blocks);
          return;
        }
        restoreSaved?.(
          blocks.map(({ id, node, index }) => ({
            json: node.toJSON() as unknown,
            index,
            assetId: id,
            file: fileFor(id),
          }))
        );
      },
    };
    if (restoreSaved === undefined) {
      shown.current = { blocks };
      setInline(removal);
      return;
    }
    const toastId = toast.add({
      title: removal.title,
      description: removal.description,
      type: "success",
      onClose: () => {
        if (shown.current?.toastId === toastId) {
          shown.current = null;
        }
      },
      actionProps: {
        children: "Undo",
        "aria-label": removal.undoLabel,
        onClick: removal.handleUndo,
      },
    });
    shown.current = { toastId, blocks };
  };
  return {
    noticeRemoval,
    notice: inline && (
      <div className="mt-4 flex items-center gap-1 rounded-md border border-border bg-popover py-1 pr-1 pl-3 text-sm">
        <output className="min-w-0 flex-1 truncate">
          {inline.title}
          {inline.description !== undefined && (
            <span className="text-muted-foreground">
              {" "}
              · {inline.description}
            </span>
          )}
        </output>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={inline.undoLabel}
          onClick={inline.handleUndo}
        >
          Undo
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Dismiss"
          onClick={close}
        >
          <XIcon aria-hidden="true" />
        </Button>
      </div>
    ),
  };
};
