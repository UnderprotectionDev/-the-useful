// Code as Paper 16.2 draws it at thumbnail size: one bar per token, coloured
// like the highlighted code, for the first lines.
const lineLimit = 8;
const characterWidth = 0.55;
const right = 24;

const tokens =
  /(?<string>"[^"]*"|'[^']*'|`[^`]*`)|(?<keyword><\/?[\w.-]+|\b(?:import|export|from|const|let|return|function|async|await|if|else|for|while|class|type|interface|new|default|def|SELECT|FROM|WHERE)\b)|(?<name>[\w-]+(?=[=(:]))|(?<text>[\w.-]+)/gu;

const fills = {
  string: "fill-syntax-string",
  keyword: "fill-syntax-keyword",
  name: "fill-syntax-function",
  text: "fill-code-foreground",
};

const tokenFill = (groups: Record<string, string | undefined> = {}) => {
  if (groups.string !== undefined) {
    return fills.string;
  }
  if (groups.keyword !== undefined) {
    return fills.keyword;
  }
  return groups.name === undefined ? fills.text : fills.name;
};

const bars = (code: string) =>
  code
    .split("\n")
    .filter((line) => line.trim() !== "")
    .slice(0, lineLimit)
    .flatMap((line, row) => {
      const indent = line.length - line.trimStart().length;
      let x = 4 + Math.min(indent * 1.5, 12);
      return [...line.matchAll(tokens)].flatMap(
        ({ 0: text, index, groups }) => {
          const width = Math.min(text.length * characterWidth, right - x);
          if (width <= 0.5) {
            return [];
          }
          const bar = {
            key: `${row}:${index}`,
            x,
            y: 4 + row * 2.5,
            width,
            fill: tokenFill(groups),
          };
          x += width + 0.6;
          return [bar];
        }
      );
    });

export const CodeMinimap = ({
  code,
  viewBox = "0 0 28 28",
  className,
}: {
  code: string;
  viewBox?: string;
  className?: string;
}) => (
  <svg aria-hidden="true" viewBox={viewBox} className={className}>
    {bars(code).map(({ key, x, y, width, fill }) => (
      <rect
        key={key}
        x={x}
        y={y}
        width={width}
        height="1.5"
        rx="0.6"
        className={fill}
      />
    ))}
  </svg>
);
