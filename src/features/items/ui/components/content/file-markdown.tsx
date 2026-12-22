import { autolinksExtension } from "@tanstack/markdown/extensions/autolinks";
import { Markdown } from "@tanstack/markdown/react";
import type {
  MarkdownComponents,
  MarkdownComponentProps,
} from "@tanstack/markdown/react";
import { createContext, use } from "react";

import { CodeBlock } from "@/components/ui/code-block";

import { HighlightedCode } from "./highlighted-code";

type OpenLink = (href: string) => (() => void) | undefined;

const StoredLinkContext = createContext<OpenLink | null>(null);
const extensions = [autolinksExtension()];

const StoredMarkdownLink = ({
  href,
  children,
}: MarkdownComponentProps<"a">) => {
  const onOpenLink = use(StoredLinkContext);
  const open = href === undefined ? undefined : onOpenLink?.(href);
  const className =
    "text-link underline underline-offset-2 focus-visible:focus-ring";
  if (open) {
    return (
      <button type="button" onClick={open} className={className}>
        {children}
      </button>
    );
  }
  if (href !== undefined && /^https?:\/\//iu.test(href)) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={className}>
        {children}
      </a>
    );
  }
  return <span>{children}</span>;
};

const components = {
  a: StoredMarkdownLink,
  img: ({ alt }) => <span>{alt}</span>,
  pre: ({ children }) => <div>{children}</div>,
  code: ({ className, children }) =>
    typeof children === "string" &&
    className !== undefined &&
    className.startsWith("language-") ? (
      <CodeBlock>
        <HighlightedCode
          label="Code example"
          text={children}
          language={className.slice("language-".length)}
        />
      </CodeBlock>
    ) : (
      <code className="rounded-sm bg-code px-1">{children}</code>
    ),
} satisfies MarkdownComponents;

export const FileMarkdown = ({
  text,
  onOpenLink,
}: {
  text: string;
  onOpenLink: OpenLink;
}) => (
  <article className="space-y-2.5 text-body/[24px] wrap-anywhere [&_blockquote]:border-l-2 [&_blockquote]:pl-4 [&_h1]:text-[22px] [&_h1]:font-bold [&_h2]:mt-6 [&_h2]:mb-2.5 [&_h2]:text-title [&_h2]:font-bold [&_h3]:mt-5 [&_h3]:font-bold [&_li]:pl-2 [&_ol]:list-decimal [&_ol]:space-y-2.5 [&_ol]:pl-6 [&_table]:block [&_table]:overflow-auto [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6">
    <StoredLinkContext value={onOpenLink}>
      <Markdown
        allowHtml={false}
        frontmatter
        headingIds={false}
        extensions={extensions}
        components={components}
      >
        {text}
      </Markdown>
    </StoredLinkContext>
  </article>
);
