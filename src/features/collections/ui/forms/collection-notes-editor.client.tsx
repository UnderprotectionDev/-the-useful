"use client";

import type { Editor } from "@tiptap/core";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { Bold, ChevronDown, Italic, Link2, List } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { contentExtensions, originalText } from "@/features/items/public";
import { contentDocumentShape, webUrl } from "@/features/items/schemas";
import type { ContentDocument } from "@/features/items/schemas";

const legacyNotes = (text: string): ContentDocument => ({
  version: 1,
  doc: {
    type: "doc",
    content: text.split(/\r?\n/u).map((paragraph) => ({
      type: "paragraph",
      content: paragraph === "" ? [] : [{ type: "text", text: paragraph }],
    })),
  },
});

const LinkMenu = ({ editor, active }: { editor: Editor; active: boolean }) => {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const value = webUrl.safeParse(url.trim()).data;
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) {
          const href: unknown = editor.getAttributes("link").href;
          setUrl(typeof href === "string" ? href : "");
        }
        setOpen(next);
      }}
    >
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Link"
            aria-pressed={active}
          />
        }
      >
        <Link2 aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent>
        <PopoverTitle>Notes link</PopoverTitle>
        <Input
          type="url"
          aria-label="Link URL"
          placeholder="https://example.com"
          value={url}
          onChange={(event) => {
            setUrl(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
            }
          }}
        />
        <div className="flex justify-end gap-2">
          {active && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                editor
                  .chain()
                  .focus()
                  .extendMarkRange("link")
                  .unsetLink()
                  .run();
                setOpen(false);
              }}
            >
              Remove link
            </Button>
          )}
          <Button
            type="button"
            disabled={value === undefined}
            onClick={() => {
              if (value === undefined) {
                return;
              }
              if (editor.state.selection.empty && !active) {
                editor
                  .chain()
                  .focus()
                  .insertContent({
                    type: "text",
                    text: value,
                    marks: [{ type: "link", attrs: { href: value } }],
                  })
                  .run();
              } else {
                editor
                  .chain()
                  .focus()
                  .extendMarkRange("link")
                  .setLink({ href: value })
                  .run();
              }
              setOpen(false);
            }}
          >
            Apply link
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
};

const CollectionNotesEditor = ({
  initial,
  notes,
  onChange,
  actions,
  children,
}: {
  initial?: ContentDocument | null;
  notes: string;
  onChange: (value: ContentDocument, plain: string) => void;
  actions: React.ReactNode;
  children: React.ReactNode;
}) => {
  const editor = useEditor({
    extensions: contentExtensions,
    content: (initial ?? legacyNotes(notes)).doc,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-label": "Notes",
        "aria-multiline": "true",
        class:
          "content-editor min-h-44 space-y-3 px-4 py-3 text-body leading-6 wrap-anywhere outline-none [&_h2]:text-xl [&_h3]:text-title [&_a]:text-link",
      },
    },
    onUpdate: ({ editor: source }) => {
      const value = contentDocumentShape.safeParse({
        version: 1,
        doc: source.getJSON(),
      });
      if (value.success) {
        onChange(value.data, originalText(value.data.doc));
      }
    },
  });
  const state = useEditorState({
    editor,
    selector: ({ editor: source }) => ({
      heading: source?.isActive("heading", { level: 2 }) ?? false,
      subheading: source?.isActive("heading", { level: 3 }) ?? false,
      bold: source?.isActive("bold") ?? false,
      italic: source?.isActive("italic") ?? false,
      bullets: source?.isActive("bulletList") ?? false,
      link: source?.isActive("link") ?? false,
    }),
  });
  if (!editor || !state) {
    return <output>Loading Notes editor…</output>;
  }
  let block = "Paragraph";
  if (state.heading) {
    block = "Heading";
  } else if (state.subheading) {
    block = "Subheading";
  }
  return (
    <section
      aria-label="Notes editor"
      className="flex min-h-[412px] flex-col overflow-hidden rounded-lg border border-input bg-background"
    >
      <div className="flex min-h-11 flex-wrap items-center gap-1 border-b border-border-raised bg-accent px-2 py-1.5">
        <div className="border-r border-divider pr-1">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button type="button" variant="ghost" size="sm" />}
            >
              {block}
              <ChevronDown aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem
                onClick={() => {
                  editor.chain().focus().setParagraph().run();
                }}
              >
                Paragraph
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  editor.chain().focus().setHeading({ level: 2 }).run();
                }}
              >
                Heading
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  editor.chain().focus().setHeading({ level: 3 }).run();
                }}
              >
                Subheading
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Bold"
          aria-pressed={state.bold}
          onClick={() => {
            editor.chain().focus().toggleBold().run();
          }}
        >
          <Bold aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Italic"
          aria-pressed={state.italic}
          onClick={() => {
            editor.chain().focus().toggleItalic().run();
          }}
        >
          <Italic aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Bulleted list"
          aria-pressed={state.bullets}
          onClick={() => {
            editor.chain().focus().toggleBulletList().run();
          }}
        >
          <List aria-hidden="true" />
        </Button>
        <LinkMenu editor={editor} active={state.link} />
        <div className="ml-auto">{actions}</div>
      </div>
      <EditorContent editor={editor} />
      {children}
    </section>
  );
};

export default CollectionNotesEditor;
