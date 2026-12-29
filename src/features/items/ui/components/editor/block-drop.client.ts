import { Extension } from "@tiptap/core";
import type { Editor } from "@tiptap/core";
import { dropCursor } from "@tiptap/pm/dropcursor";
import { Fragment, Slice } from "@tiptap/pm/model";
import { NodeSelection, Plugin, Selection } from "@tiptap/pm/state";
import { dropPoint } from "@tiptap/pm/transform";
import { EditorView } from "@tiptap/pm/view";

interface Point {
  left: number;
  top: number;
}

const wholeBlocks = (slice: Slice) =>
  slice.openStart === 0 &&
  slice.openEnd === 0 &&
  slice.content.firstChild?.isBlock === true;

// ProseMirror places a dropped block by how far along the line the pointer is.
// People aim with height: the upper half of a block means before it, the lower
// half after it.
const nearestEdge = (view: EditorView, point: Point) => {
  const found = view.posAtCoords(point);
  if (!found) {
    return null;
  }
  const $pos = view.state.doc.resolve(found.pos);
  const start = $pos.parent.isTextblock ? $pos.before() : found.inside;
  const node = start < 0 ? null : view.state.doc.nodeAt(start);
  const dom = node && view.nodeDOM(start);
  if (
    !node ||
    !(node.isTextblock || node.isAtom) ||
    !(dom instanceof Element)
  ) {
    return found.pos;
  }
  const { top, height } = dom.getBoundingClientRect();
  return point.top < top + height / 2 ? start : start + node.nodeSize;
};

const blockPoint = (view: EditorView, point: Point, slice: Slice) => {
  const edge = nearestEdge(view, point);
  return edge === null ? null : dropPoint(view.state.doc, edge, slice);
};

// A field the pointer crosses, such as a code block's Filename, takes the
// selection. ProseMirror removes the selection on a move unless the drag names
// its source, and would then leave a copy behind.
const keepSource = ({ dragging, state }: EditorView) => {
  if (
    dragging !== null &&
    !("node" in dragging && dragging.node instanceof Selection)
  ) {
    Object.assign(dragging, { node: state.selection });
  }
};

// Files become blocks once they are read; a rule fits wherever they do.
const fileSlice = (view: EditorView) => {
  const block = view.state.schema.nodes.horizontalRule?.create();
  return block ? new Slice(Fragment.from(block), 0, 0) : Slice.empty;
};

const eventPoint = ({ clientX, clientY }: MouseEvent): Point => ({
  left: clientX,
  top: clientY,
});

// Puts the dragged content at `at`, taking it from where it was on a move.
export const placeDragged = (
  view: EditorView,
  slice: Slice,
  { at, move }: { at: number; move: boolean }
) => {
  const { dragging, state } = view;
  const { tr } = state;
  if (move) {
    const source =
      dragging !== null &&
      "node" in dragging &&
      dragging.node instanceof Selection
        ? dragging.node
        : state.selection;
    if (at >= source.from && at <= source.to) {
      return;
    }
    source.replace(tr);
  }
  const start = tr.mapping.map(at);
  // A copied block has its own node identity, including when its URL matches
  // an original template link. A move keeps the existing nodes.
  const inserted =
    !move && dragging !== null
      ? Slice.fromJSON(state.schema, slice.toJSON())
      : slice;
  tr.insert(start, inserted.content);
  if (slice.content.childCount === 1 && tr.doc.nodeAt(start)?.isAtom === true) {
    tr.setSelection(NodeSelection.create(tr.doc, start));
  }
  view.dispatch(tr.scrollIntoView().setMeta("uiEvent", "drop"));
  view.focus();
  // Safari widens the selection to the text on both sides while the moved
  // block is drawn again, and the next drag would then take that text along.
  requestAnimationFrame(() => {
    if (
      !view.isDestroyed &&
      view.state.doc === tr.doc &&
      !view.state.selection.eq(tr.selection)
    ) {
      view.dispatch(view.state.tr.setSelection(tr.selection));
    }
  });
};

// Dropped blocks and files land between blocks, where the line shows.
export const BlockDrop = Extension.create<{
  onFiles: (editor: Editor, files: File[], pos: number) => void;
}>({
  name: "blockDrop",
  addProseMirrorPlugins() {
    const { editor, options } = this;
    let filesOver = false;
    const cursor = dropCursor({ color: "currentColor", width: 2 });
    return [
      new Plugin({
        // The same line as Dropcursor, told the place this drop will use.
        view: (view) => {
          const over = (event: DragEvent) => {
            filesOver =
              view.dragging === null &&
              event.dataTransfer?.types.includes("Files") === true;
          };
          const started = () => {
            keepSource(view);
          };
          view.dom.addEventListener("dragover", over, true);
          // Runs after ProseMirror's own listener has described the drag.
          view.dom.addEventListener("dragstart", started);
          const placed: unknown = Object.create(view, {
            posAtCoords: {
              value: (point: Point) => {
                const found = view.posAtCoords(point);
                const slice = filesOver
                  ? fileSlice(view)
                  : view.dragging?.slice;
                if (!found || !slice || !wholeBlocks(slice)) {
                  return found;
                }
                const pos = blockPoint(view, point, slice);
                return pos === null ? found : { ...found, pos };
              },
            },
          });
          const line =
            placed instanceof EditorView
              ? cursor.spec.view?.(placed)
              : undefined;
          return {
            ...line,
            update: (_view, previous) => {
              line?.update?.(view, previous);
            },
            destroy: () => {
              view.dom.removeEventListener("dragover", over, true);
              view.dom.removeEventListener("dragstart", started);
              line?.destroy?.();
            },
          };
        },
        props: {
          handleDOMEvents: {
            // A block is selected as soon as its handle is pressed. ProseMirror
            // would otherwise drag a selected block that shares an edge with it.
            mousedown: (view, event) => {
              const { button, shiftKey, target } = event;
              if (
                button !== 0 ||
                shiftKey ||
                !(target instanceof Element) ||
                target.closest("[data-drag-handle]") === null
              ) {
                return false;
              }
              view.state.doc.descendants((node, pos) => {
                if (
                  node.isBlock &&
                  node.isAtom &&
                  view.nodeDOM(pos)?.contains(target) === true
                ) {
                  view.dispatch(
                    view.state.tr.setSelection(
                      NodeSelection.create(view.state.doc, pos)
                    )
                  );
                }
              });
              return false;
            },
          },
          handleDrop: (view, event, slice, move) => {
            const files = [...(event.dataTransfer?.files ?? [])];
            const point = eventPoint(event);
            if (view.dragging === null && files.length > 0) {
              event.preventDefault();
              event.stopPropagation();
              options.onFiles(
                editor,
                files,
                blockPoint(view, point, fileSlice(view)) ??
                  view.state.doc.content.size
              );
              return true;
            }
            const at = wholeBlocks(slice)
              ? blockPoint(view, point, slice)
              : null;
            if (at === null) {
              return false;
            }
            placeDragged(view, slice, { at, move });
            return true;
          },
        },
      }),
    ];
  },
});
