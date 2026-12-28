import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import {
  AlignCenterIcon,
  AlignLeftIcon,
  AlignRightIcon,
  BaselineIcon,
  CheckIcon,
  ChevronDownIcon,
  HighlighterIcon,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import type { ComponentProps, ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Toggle } from "@/components/ui/toggle";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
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
import { cn } from "@/lib/utils";

import { besideBlock, blockActions } from "./editor-actions";

// Paper 04.2 toolbar: 28 px ghost controls; a pressed control fills with
// the selection surface.
export const toolbarControl =
  "size-7 min-w-7 rounded-sm px-0 text-muted-foreground hover:text-foreground aria-pressed:bg-selection aria-pressed:text-foreground";

export const ToolbarDivider = ({ className }: { className?: string }) => (
  <span
    aria-hidden="true"
    className={cn("h-[18px] w-px shrink-0 bg-divider", className)}
  />
);

// Formatting state uses the shadcn Toggle (aria-pressed); one-shot actions
// stay plain buttons.
export const ToolbarButton = ({
  label,
  icon: Icon,
  glyph,
  active,
  disabled,
  onClick,
}: {
  label: string;
  icon?: LucideIcon;
  glyph?: ReactNode;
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
      {Icon ? <Icon aria-hidden="true" className="size-3.5" /> : glyph}
    </TooltipTrigger>
    <TooltipContent>{label}</TooltipContent>
  </Tooltip>
);

// A native select drawn as a Paper ghost trigger ("Paragraph ⌄"): it sizes to
// the chosen option and keeps native keyboard and form behaviour.
const GhostSelect = ({ className, ...props }: ComponentProps<"select">) => (
  <span className="relative inline-flex shrink-0 has-[select:disabled]:opacity-disabled">
    <select
      {...props}
      className={cn(
        "field-sizing-content h-7 min-w-0 cursor-pointer appearance-none rounded-sm bg-transparent pr-6 pl-2 text-sm text-muted-foreground transition-colors outline-none hover:bg-highlight hover:text-foreground focus-visible:focus-ring disabled:cursor-not-allowed",
        className
      )}
    />
    <ChevronDownIcon
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 right-2 size-2.5 -translate-y-1/2 text-subtle-foreground"
    />
  </span>
);

const Option = (props: ComponentProps<"option">) => (
  <option className="bg-[Canvas] text-[CanvasText]" {...props} />
);

const levels = [1, 2, 3, 4, 5, 6] as const;
const alignIcons = {
  left: AlignLeftIcon,
  center: AlignCenterIcon,
  right: AlignRightIcon,
};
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
            size="icon-sm"
            disabled={disabled}
            aria-label={label}
            title={label}
            className={toolbarControl}
          />
        }
      >
        <span className="relative flex">
          <Icon aria-hidden="true" className="size-3.5" />
          {active !== null && (
            <span
              aria-hidden="true"
              className="absolute -bottom-1 left-0 h-0.5 w-3.5 rounded-full"
              style={{ backgroundColor: swatch(active) }}
            />
          )}
        </span>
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
    <>
      <GhostSelect
        aria-label="Block style"
        className="field-sizing-fixed w-[120px] text-foreground"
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
            besideBlock((active) =>
              active.chain().focus().setHeading({ level }).run()
            )(editor);
          }
        }}
      >
        <Option value="other" disabled>
          Block
        </Option>
        <Option value="text">Paragraph</Option>
        {levels.map((level) => (
          <Option key={level} value={`h${level}`}>
            Heading {level}
          </Option>
        ))}
      </GhostSelect>
      <ToolbarDivider />
      <GhostSelect
        aria-label="Font family"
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
        <Option value="">Sans</Option>
        {textFonts.map((font) => (
          <Option key={font} value={font}>
            {fontLabels[font]}
          </Option>
        ))}
      </GhostSelect>
      <GhostSelect
        aria-label="Font size"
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
        <Option value="">15</Option>
        {textSizes.map((size) => (
          <Option key={size} value={size}>
            {size.replace("px", "")}
          </Option>
        ))}
      </GhostSelect>
      <ToolbarDivider />
      {(["left", "center", "right"] as const).map((alignment) => (
        <ToolbarButton
          key={alignment}
          label={`Align ${alignment}`}
          icon={alignIcons[alignment]}
          active={state.align === alignment}
          disabled={disabled || state.code}
          onClick={() => {
            editor.chain().focus().setTextAlign(alignment).run();
          }}
        />
      ))}
      <ToolbarDivider />
      <ColorPicker
        label="Text color"
        icon={BaselineIcon}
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
    </>
  );
};
