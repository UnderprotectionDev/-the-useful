import { decodeHTML } from "entities";

import type { LinkMetadata } from "@/features/items/schemas";
import { fetchPublicHtml } from "@/server/http/public-html.server";

const clean = (value: string) => decodeHTML(value).trim().slice(0, 2000);
const safeUrl = (value: string, base: string) => {
  try {
    const url = new URL(value, base);
    return ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.href.slice(0, 2000)
      : null;
  } catch {
    return null;
  }
};
export const readLinkMetadata = async (url: string): Promise<LinkMetadata> => {
  const html = await fetchPublicHtml(url);
  if (html === null) {
    return {};
  }
  const metadata: LinkMetadata = {};
  let title = "";
  try {
    await new HTMLRewriter()
      .on("title", {
        text(chunk) {
          title += chunk.text;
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
