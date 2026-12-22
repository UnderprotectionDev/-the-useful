import handler, { createServerEntry } from "@tanstack/react-start/server-entry";

import { compressHtml } from "@/server/http/compress-html.server";

export default createServerEntry({
  async fetch(request, options) {
    return compressHtml(request, await handler.fetch(request, options));
  },
});
