import { Extension } from "@tiptap/core";
import type { Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { useEditorState } from "@tiptap/react";
import { ChevronRight } from "lucide-react";
import { useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { templateTokens } from "@/features/items/content/templates";
import { InspectorSection } from "@/features/items/ui/components/detail/item-page-layout";

const variableRanges = (doc: Node) => {
  const ranges: ReturnType<typeof templateTokens> = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) {
      return true;
    }
    if (node.type.name !== "codeBlock") {
      const start = pos + 1;
      const text = node.textBetween(0, node.content.size, "", "\n");
      ranges.push(
        ...templateTokens(text).flatMap((token) =>
          token.escaped
            ? []
            : [{ ...token, from: start + token.from, to: start + token.to }]
        )
      );
    }
    return false;
  });
  return ranges;
};

const decorateVariables = (doc: Node) =>
  DecorationSet.create(
    doc,
    variableRanges(doc).map(({ from, to }) =>
      Decoration.inline(from, to, { "data-editor-variable": "" })
    )
  );

// Decorations belong to the editor view. The saved text retains its literal syntax.
export const TemplateDecorations = Extension.create({
  name: "templateDecorations",
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        state: {
          init: (_, { doc }) => decorateVariables(doc),
          apply: (transaction, previous) =>
            transaction.docChanged
              ? decorateVariables(transaction.doc)
              : previous,
        },
        props: {
          decorations(state) {
            return this.getState(state);
          },
        },
      }),
    ];
  },
});

export const MakeVariable = ({ editor }: { editor: Editor }) => {
  const [open, setOpen] = useState(false);
  const [suggested, setSuggested] = useState("");
  const [anchor, setAnchor] = useState<{
    getBoundingClientRect: () => DOMRect;
    contextElement: Element;
  }>();
  const [error, setError] = useState("");
  const name = useRef<HTMLInputElement>(null);
  const id = useId();
  const canInsert = useEditorState({
    editor,
    selector: ({ editor: active }) => {
      const { $from, $to } = active.state.selection;
      return (
        $from.sameParent($to) &&
        $from.parent.isTextblock &&
        $from.parent.type.name !== "codeBlock"
      );
    },
  });
  const closeAndFocusEditor = () => {
    setOpen(false);
    editor.commands.focus();
  };
  return (
    <Popover
      open={open}
      onOpenChange={(next, { reason }) => {
        if (reason === "escape-key") {
          closeAndFocusEditor();
          return;
        }
        if (next) {
          const { from, to } = editor.state.selection;
          setSuggested(editor.state.doc.textBetween(from, to, " ", " ").trim());
          setAnchor(
            from === to
              ? undefined
              : {
                  contextElement: editor.view.dom,
                  getBoundingClientRect: () => {
                    const { right, top, bottom } = editor.view.coordsAtPos(
                      editor.state.selection.to
                    );
                    return new DOMRect(right, top, 0, bottom - top);
                  },
                }
          );
          setError("");
        }
        setOpen(next);
      }}
    >
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 font-normal underline underline-offset-2"
          />
        }
        disabled={!canInsert}
      >
        Make variable
      </PopoverTrigger>
      <PopoverContent
        align={anchor === undefined ? "end" : "center"}
        side={anchor === undefined ? "bottom" : "right"}
        sideOffset={anchor === undefined ? 8 : 32}
        anchor={anchor}
        initialFocus={name}
        finalFocus={false}
        className="w-[352px] max-w-(--available-width) gap-3 border border-border p-4"
      >
        <PopoverTitle>Make variable</PopoverTitle>
        <form
          autoComplete="off"
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            const fields = new FormData(event.currentTarget);
            const nameField = fields.get("name");
            const defaultField = fields.get("default");
            const variableName =
              typeof nameField === "string" ? nameField.trim() : "";
            const fallback =
              typeof defaultField === "string" ? defaultField : "";
            const literal = `{{${variableName}${fallback === "" ? "" : `:${fallback}`}}}`;
            const [token] = templateTokens(literal);
            if (
              token?.name !== variableName ||
              token.to !== literal.length ||
              (token.defaultValue ?? "") !== fallback
            ) {
              setError(
                "Use a valid name and a default without braces or line breaks."
              );
              return;
            }
            const { from, to } = editor.state.selection;
            const transaction = editor.state.tr.insertText(literal, from, to);
            const $from = transaction.doc.resolve(from);
            const text = $from.parent.textBetween(
              0,
              $from.parent.content.size,
              "",
              "\n"
            );
            const inserted = templateTokens(text).some(
              (range) =>
                !range.escaped &&
                range.from === $from.parentOffset &&
                range.to === $from.parentOffset + literal.length
            );
            if (!inserted) {
              setError(
                "Choose a position outside an existing variable or escape."
              );
              return;
            }
            editor.view.dispatch(transaction);
            closeAndFocusEditor();
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label
              htmlFor={`${id}-name`}
              className="text-caption font-normal text-subtle-foreground"
            >
              Name
            </Label>
            <Input
              ref={name}
              id={`${id}-name`}
              name="name"
              required
              aria-invalid={Boolean(error)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label
              htmlFor={`${id}-default`}
              className="text-caption font-normal text-subtle-foreground"
            >
              Default (optional)
            </Label>
            <Input
              id={`${id}-default`}
              name="default"
              defaultValue={suggested}
            />
            <p className="text-caption text-muted-foreground">
              Leave blank to require an answer.
            </p>
          </div>
          {error && (
            <p role="alert" className="text-caption text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2 pt-1">
            <Button type="submit" variant="outline">
              Insert variable
            </Button>
            <Button type="button" variant="ghost" onClick={closeAndFocusEditor}>
              Cancel
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
};

export const TemplateVariableList = ({ editor }: { editor: Editor }) => {
  const variables = useEditorState({
    editor,
    selector: ({ editor: active }) => {
      const definitions = new Map<
        string,
        {
          name: string;
          from: number;
          to: number;
          defaultValue?: string;
          uses: number;
        }
      >();
      for (const token of variableRanges(active.state.doc)) {
        const previous = definitions.get(token.name);
        definitions.set(
          token.name,
          previous
            ? {
                ...previous,
                defaultValue: previous.defaultValue ?? token.defaultValue,
                uses: previous.uses + 1,
              }
            : { ...token, uses: 1 }
        );
      }
      return [...definitions.values()];
    },
  });
  return (
    <InspectorSection>
      <div>
        <h2 className="text-label font-semibold">Template variables</h2>
        <p className="mt-1 text-caption text-subtle-foreground">
          Found in the text. Select a variable to edit its definition.
        </p>
      </div>
      {variables.length === 0 ? (
        <p className="text-caption text-muted-foreground">
          Use Make variable in the Content toolbar to add a variable.
        </p>
      ) : (
        <ul className="-my-1 divide-y divide-divider">
          {variables.map(({ name, defaultValue, from, to, uses }) => (
            <li key={name}>
              <Button
                type="button"
                variant="ghost"
                className="h-auto min-h-10 w-full justify-between gap-2 rounded-none px-0 py-1 text-left font-normal whitespace-normal"
                onClick={() => {
                  editor
                    .chain()
                    .focus()
                    .setTextSelection({ from, to })
                    .scrollIntoView()
                    .run();
                }}
              >
                <span className="flex min-w-0 flex-col">
                  <span className="wrap-anywhere text-link">{name}</span>
                  <span className="text-caption wrap-anywhere text-muted-foreground">
                    {defaultValue === undefined
                      ? "No default"
                      : `Default: ${defaultValue}`}{" "}
                    · {uses} {uses === 1 ? "use" : "uses"}
                  </span>
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="size-3.5 text-muted-foreground"
                />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </InspectorSection>
  );
};
