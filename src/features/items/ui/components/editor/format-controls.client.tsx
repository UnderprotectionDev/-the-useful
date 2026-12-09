import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import {
  CheckIcon,
  ChevronDownIcon,
  HighlighterIcon,
  PaletteIcon,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  allowedStyle,
  displayTextColor,
  highlightColors,
  identityColor,
  textAlignments,
  textColors,
  textFonts,
  textSizes,
} from "@/features/items/content/formatting";

import { blockActions } from "./editor-actions";

const levels = [1, 2, 3, 4, 5, 6] as const;
const fontLabels = {
  "sans-serif": "Sans serif",
  serif: "Serif",
  monospace: "Monospace",
  "system-ui": "System UI",
  Arial: "Arial",
  Verdana: "Verdana",
  Georgia: "Georgia",
  "Times New Roman": "Times New Roman",
  "Courier New": "Courier New",
};
const colorNames = [
  "Slate",
  "Red",
  "Orange",
  "Amber",
  "Green",
  "Blue",
  "Purple",
];
const highlightNames = ["Yellow", "Orange", "Rose", "Green", "Blue", "Purple"];

const ColorPicker = ({
  label,
  icon: Icon,
  colors,
  names,
  active,
  disabled,
  apply,
  swatch = identityColor,
}: {
  swatch?: (color: string) => string;
  label: string;
  icon: LucideIcon;
  colors: readonly string[];
  names: readonly string[];
  active: string | null;
  disabled: boolean;
  apply: (value: string | null) => void;
}) => {
  const [open, setOpen] = useState(false);
  const choose = (value: string | null) => {
    apply(value);
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            aria-label={label}
            title={label}
            className="gap-0.5 px-1.5 text-muted-foreground"
          />
        }
      >
        <span className="flex flex-col items-center gap-0.5">
          <Icon aria-hidden="true" className="size-4" />
          <span
            className="h-0.5 w-4 rounded-full bg-current"
            style={{
              backgroundColor: active === null ? undefined : swatch(active),
            }}
          />
        </span>
        <ChevronDownIcon aria-hidden="true" className="size-3" />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        finalFocus={false}
        className="w-64 space-y-1"
      >
        <PopoverTitle>{label}</PopoverTitle>
        <ToggleGroup
          aria-label={label}
          variant="outline"
          size="sm"
          spacing={1.5}
          className="grid grid-cols-7"
          value={active === null ? [] : [active]}
          onValueChange={([color]) => {
            choose(color ?? null);
          }}
        >
          {colors.map((color, index) => (
            <ToggleGroupItem
              key={color}
              value={color}
              aria-label={`${label}: ${names[index] ?? color}`}
              title={names[index]}
              className="rounded-md px-0 aria-pressed:ring-2 aria-pressed:ring-ring"
            >
              <span
                className="flex size-4 items-center justify-center rounded-sm"
                style={{ backgroundColor: swatch(color) }}
              >
                {active === color && (
                  <CheckIcon
                    aria-hidden="true"
                    className="size-3 text-background mix-blend-difference"
                  />
                )}
              </span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="justify-start"
          onClick={() => {
            choose(null);
          }}
        >
          Reset {label.toLowerCase()}
        </Button>
      </PopoverContent>
    </Popover>
  );
};

export const FormatControls = ({
  editor,
  disabled,
}: {
  editor: Editor;
  disabled: boolean;
}) => {
  const state = useEditorState({
    editor,
    selector: ({ editor: active }) => {
      const attrs = active.getAttributes("textStyle");
      const style = levels.find((level) =>
        active.isActive("heading", { level })
      );
      const align = textAlignments.find((value) =>
        active.isActive({ textAlign: value })
      );
      let block = active.isActive("paragraph") ? "text" : "other";
      if (style !== undefined) {
        block = `h${style}`;
      }
      return {
        block,
        font: allowedStyle(attrs.fontFamily, textFonts),
        size: allowedStyle(attrs.fontSize, textSizes),
        color: allowedStyle(attrs.color, textColors),
        highlight: allowedStyle(
          active.getAttributes("highlight").color,
          highlightColors
        ),
        align: align ?? "left",
        code: active.isActive("codeBlock") || active.isActive("code"),
      };
    },
  });
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <NativeSelect
        aria-label="Block style"
        size="sm"
        className="w-28"
        value={state.block}
        disabled={disabled}
        onChange={(event) => {
          const { value } = event.target;
          if (value === "text") {
            blockActions.find(({ label }) => label === "Text")?.run(editor);
            return;
          }
          const level = levels.find((entry) => `h${entry}` === value);
          if (level !== undefined) {
            editor.chain().focus().setHeading({ level }).run();
          }
        }}
      >
        <NativeSelectOption value="other" disabled>
          Block
        </NativeSelectOption>
        <NativeSelectOption value="text">Text</NativeSelectOption>
        {levels.map((level) => (
          <NativeSelectOption key={level} value={`h${level}`}>
            Heading {level}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <NativeSelect
        aria-label="Font family"
        size="sm"
        className="w-44"
        value={state.font ?? ""}
        disabled={disabled || state.code}
        onChange={(event) => {
          const value = allowedStyle(event.target.value, textFonts);
          if (value === null) {
            editor.chain().focus().unsetFontFamily().run();
          } else {
            editor.chain().focus().setFontFamily(value).run();
          }
        }}
      >
        <NativeSelectOption value="">Default font</NativeSelectOption>
        {textFonts.map((font) => (
          <NativeSelectOption key={font} value={font}>
            {fontLabels[font]}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <NativeSelect
        aria-label="Font size"
        size="sm"
        className="w-20"
        value={state.size ?? ""}
        disabled={disabled || state.code}
        onChange={(event) => {
          const value = allowedStyle(event.target.value, textSizes);
          if (value === null) {
            editor.chain().focus().unsetFontSize().run();
          } else {
            editor.chain().focus().setFontSize(value).run();
          }
        }}
      >
        <NativeSelectOption value="">Size</NativeSelectOption>
        {textSizes.map((size) => (
          <NativeSelectOption key={size} value={size}>
            {size.replace("px", "")}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <NativeSelect
        aria-label="Text alignment"
        size="sm"
        className="w-24"
        value={state.align}
        disabled={disabled || state.code}
        onChange={(event) => {
          const alignment = allowedStyle(event.target.value, textAlignments);
          if (alignment !== null) {
            editor.chain().focus().setTextAlign(alignment).run();
          }
        }}
      >
        <NativeSelectOption value="left">Left</NativeSelectOption>
        <NativeSelectOption value="center">Center</NativeSelectOption>
        <NativeSelectOption value="right">Right</NativeSelectOption>
        <NativeSelectOption value="justify">Justify</NativeSelectOption>
      </NativeSelect>
      <div className="flex items-center gap-0.5 border-l pl-1.5">
        <ColorPicker
          label="Text color"
          icon={PaletteIcon}
          colors={textColors}
          names={colorNames}
          swatch={displayTextColor}
          active={state.color}
          disabled={disabled || state.code}
          apply={(value) => {
            if (value === null) {
              editor.chain().focus().unsetColor().run();
            } else {
              editor.chain().focus().setColor(value).run();
            }
          }}
        />
        <ColorPicker
          label="Highlight"
          icon={HighlighterIcon}
          colors={highlightColors}
          names={highlightNames}
          active={state.highlight}
          disabled={disabled || state.code}
          apply={(value) => {
            if (value === null) {
              editor.chain().focus().unsetHighlight().run();
            } else {
              editor.chain().focus().setHighlight({ color: value }).run();
            }
          }}
        />
      </div>
    </div>
  );
};
