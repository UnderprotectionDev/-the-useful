// In-memory S3-compatible endpoint for isolated verification runs. It covers
// the path-style object calls the storage adapter uses (PUT, GET, HEAD,
// DELETE) and ListObjectsV2 for storage assertions. Real deployments use
// Cloudflare R2.
const endpoint = new URL(Bun.env.S3_ENDPOINT ?? "http://127.0.0.1:9100");
let failPut = false;
let successfulPutsBeforeFailure: number | undefined;
const failedDeletes = new Set<string>();
const failedReads = new Set<string>();
const objects = new Map<string, ArrayBuffer>();

const putObject = async (request: Request, id: string) => {
  const bytes = await request.arrayBuffer();
  if (failPut || successfulPutsBeforeFailure === 0) {
    return new Response("Access denied", { status: 403 });
  }
  objects.set(id, bytes);
  if (successfulPutsBeforeFailure !== undefined) {
    successfulPutsBeforeFailure -= 1;
  }
  return new Response(null, { headers: { ETag: '"stub"' } });
};

const escapeXml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

const listing = (bucket: string, prefix: string) => {
  const keys = [...objects.keys()]
    .filter((key) => key.startsWith(`${bucket}/${prefix}`))
    .map((key) => key.slice(bucket.length + 1));
  const contents = keys
    .map(
      (key) =>
        `<Contents><Key>${escapeXml(key)}</Key><Size>${objects.get(`${bucket}/${key}`)?.byteLength ?? 0}</Size><LastModified>${new Date().toISOString()}</LastModified><ETag>"stub"</ETag><StorageClass>STANDARD</StorageClass></Contents>`
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?><ListBucketResult><Name>${escapeXml(bucket)}</Name><Prefix>${escapeXml(prefix)}</Prefix><KeyCount>${keys.length}</KeyCount><MaxKeys>1000</MaxKeys><IsTruncated>false</IsTruncated>${contents}</ListBucketResult>`;
};

const toggleObjectFailure = (
  request: Request,
  url: URL,
  failures: Set<string>
) => {
  const assetId = url.searchParams.get("assetId");
  if (assetId === null) {
    return new Response("Missing asset ID", { status: 400 });
  }
  if (request.method === "PUT") {
    failures.add(assetId);
  } else {
    failures.delete(assetId);
  }
  return new Response(null, { status: 204 });
};

const prefixRange = /^bytes=0-(?<end>\d+)$/u;

const serveObject = (request: Request, bytes: ArrayBuffer) => {
  const headers = new Headers({
    "Content-Length": String(bytes.byteLength),
    "Content-Type": "application/octet-stream",
    ETag: '"stub"',
    "Last-Modified": new Date().toUTCString(),
  });
  if (request.method === "HEAD") {
    return new Response(null, { headers });
  }
  const range = request.headers.get("range");
  if (range === null) {
    return new Response(bytes, { headers });
  }
  const end = prefixRange.exec(range)?.groups?.end;
  if (end === undefined || bytes.byteLength === 0) {
    return new Response(null, { status: 416 });
  }
  const length = Math.min(bytes.byteLength, Number(end) + 1);
  headers.set("Content-Length", String(length));
  headers.set("Content-Range", `bytes 0-${length - 1}/${bytes.byteLength}`);
  return new Response(bytes.slice(0, length), { status: 206, headers });
};

Bun.serve({
  hostname: endpoint.hostname,
  port: Number(endpoint.port),
  fetch: async (request) => {
    const url = new URL(request.url);
    if (url.pathname === "/__test_fail_put") {
      const after = url.searchParams.get("after");
      failPut = request.method === "PUT" && after === null;
      successfulPutsBeforeFailure =
        after !== null && request.method === "PUT" ? Number(after) : undefined;
      return new Response(null, { status: 204 });
    }
    if (url.pathname === "/__test_fail_get") {
      return toggleObjectFailure(request, url, failedReads);
    }
    if (url.pathname === "/__test_fail_delete") {
      return toggleObjectFailure(request, url, failedDeletes);
    }
    const [bucket = "", ...rest] = decodeURIComponent(url.pathname)
      .slice(1)
      .split("/");
    const key = rest.join("/");
    if (key === "" && request.method === "GET") {
      return new Response(
        listing(bucket, url.searchParams.get("prefix") ?? ""),
        { headers: { "Content-Type": "application/xml" } }
      );
    }
    const id = `${bucket}/${key}`;
    switch (request.method) {
      case "PUT": {
        return await putObject(request, id);
      }
      case "GET":
      case "HEAD": {
        if (request.method === "GET" && failedReads.has(key)) {
          return new Response(
            "<Error><Code>ServiceUnavailable</Code><Message>Try again</Message></Error>",
            { status: 503, headers: { "Content-Type": "application/xml" } }
          );
        }
        const bytes = objects.get(id);
        if (!bytes) {
          return new Response(null, { status: 404 });
        }
        return serveObject(request, bytes);
      }
      case "DELETE": {
        if (failedDeletes.has(key)) {
          return new Response("Access denied", { status: 403 });
        }
        objects.delete(id);
        return new Response(null, { status: 204 });
      }
      default: {
        return new Response(null, { status: 405 });
      }
    }
  },
});
