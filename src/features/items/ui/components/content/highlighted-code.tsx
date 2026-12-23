import { CodeBlockContent, CodeBlockLine } from "@/components/ui/code-block";
import { useHighlightedCode } from "@/hooks/use-highlighted-code";

export const HighlightedCode = ({
  text,
  language,
  label,
  className,
  preview = false,
  lineNumbers = false,
  wrap = false,
  maxLines,
  startLine = 1,
}: {
  text: string;
  language: string;
  label: string;
  className?: string;
  /** A decorative thumbnail inside a link: not a separate keyboard stop. */
  preview?: boolean;
  lineNumbers?: boolean;
  wrap?: boolean;
  maxLines?: number;
  startLine?: number;
}) => {
  const endLine = maxLines === undefined ? undefined : startLine - 1 + maxLines;
  const lines = useHighlightedCode(text, language, endLine);
  return (
    <CodeBlockContent
      aria-label={label}
      className={className}
      lineNumbers={lineNumbers}
      startLine={startLine}
      wrap={wrap}
      {...(preview && { tabIndex: -1 })}
    >
      {lines.slice(startLine - 1, endLine).map((line, index) => (
        <CodeBlockLine key={index}>{line}</CodeBlockLine>
      ))}
    </CodeBlockContent>
  );
};
