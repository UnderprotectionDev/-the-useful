import { decodeHTML } from "entities";

import type { LinkMetadata } from "@/features/items/schemas";
import { fetchPublicHtml } from "@/server/http/public-html.server";

const clean = (value: string) => {
  // The UTF-8 round-trip replaces lone surrogates with U+FFFD so the value is
  // valid Unicode for JSON storage.
  const text = new TextDecoder()
    .decode(new TextEncoder().encode(decodeHTML(value)))
    .replaceAll("\0", "")
    .trim();
  let result = "";
  let count = 0;
  for (const character of text) {
    if (count === 2000) {
      break;
    }
    result += character;
    count += 1;
  }
  return result;
};
const safeUrl = (value: string, base: string) => {
  try {
    const url = new URL(decodeHTML(value), base);
    if (
      ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password &&
      url.href.length <= 2000
    ) {
      return url.href;
    }
    return null;
  } catch {
    return null;
  }
};
export const extractLinkMetadata = async (
  html: string,
  url: string
): Promise<LinkMetadata> => {
  const metadata: LinkMetadata = {};
  let title = "";
  let titles = 0;
  try {
    await new HTMLRewriter()
      // Only the first title names the page; inline icons carry their own.
      .on("title", {
        element() {
          titles += 1;
        },
        text(chunk) {
          if (titles === 1) {
            title += chunk.text;
          }
        },
      })
      .on("meta", {
        element(element) {
          const key =
            element.getAttribute("property") ?? element.getAttribute("name");
          const value = element.getAttribute("content");
          if (value === null || value === "") {
            return;
          }
          if (key === "og:title") {
            metadata.title = clean(value);
          }
          if (key === "og:description" || key === "description") {
            metadata.description ??= clean(value);
          }
          if (key === "og:site_name") {
            metadata.site = clean(value);
          }
          if (key === "og:image" || key === "twitter:image") {
            const image = safeUrl(value, url);
            if (image !== null) {
              metadata.image ??= image;
            }
          }
        },
      })
      .on("link[rel*=icon]", {
        element(element) {
          const href = element.getAttribute("href");
          if (href !== null && href !== "") {
            const favicon = safeUrl(href, url);
            if (favicon !== null) {
              metadata.favicon ??= favicon;
            }
          }
        },
      })
      .transform(new Response(html))
      .text();
    if ((metadata.title ?? "") === "" && title !== "") {
      metadata.title = clean(title);
    }
    return metadata;
  } catch {
    return {};
  }
};

export const readLinkMetadata = async (url: string): Promise<LinkMetadata> => {
  try {
    const page = await fetchPublicHtml(url);
    return page === null ? {} : await extractLinkMetadata(page.html, page.url);
  } catch {
    return {};
  }
};
