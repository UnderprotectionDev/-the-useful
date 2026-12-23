import { Resolver } from "node:dns/promises";
import { BlockList, isIPv4 } from "node:net";

const blocked = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
] as const) {
  blocked.addSubnet(network, prefix, "ipv4");
}

const publicIPv4 = (address: string) =>
  isIPv4(address) && !blocked.check(address, "ipv4");

const maxBytes = 256 * 1024;
// Reads at most maxBytes: a page's metadata is in its head, at the start, so the
// rest of a longer page is left unread.
export const boundedHtml = async (response: Response) => {
  if (!response.body) {
    return null;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let html = "";
  try {
    while (true) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- a stream reader must be consumed sequentially.
      const { done, value } = await reader.read();
      if (done) {
        return html + decoder.decode();
      }
      const rest = maxBytes - size;
      html += decoder.decode(value.subarray(0, rest), { stream: true });
      if (value.byteLength >= rest) {
        return html;
      }
      size += value.byteLength;
    }
  } finally {
    await reader.cancel();
  }
};

// The public IPv4 address of a URL the policy allows, or null.
const publicAddress = async (url: URL) => {
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.port ||
    url.hostname.startsWith("[")
  ) {
    return null;
  }
  const addresses = isIPv4(url.hostname)
    ? [url.hostname]
    : await new Resolver({ timeout: 1000, tries: 1 }).resolve4(url.hostname);
  const [address] = addresses;
  return address !== undefined && addresses.every(publicIPv4) ? address : null;
};

// Connect to the checked IPv4 address, not a re-resolved hostname.
// HTTPS still verifies the original hostname; never forward credentials.
const connect = async (url: URL, address: string, signal: AbortSignal) => {
  const target = new URL(url);
  target.hostname = address;
  return await fetch(target, {
    headers: { Host: url.host, Accept: "text/html" },
    tls: { serverName: url.hostname, rejectUnauthorized: true },
    redirect: "manual",
    proxy: false,
    signal,
  });
};

const maxRedirects = 5;
const redirectStatuses = new Set([301, 302, 303, 307, 308]);

// Reads a public page and the address it was read from. fetch never follows a
// redirect itself: every hop passes the same checks as the first address, and
// all hops share one time limit.
export const fetchPublicHtml = async (value: string, request = connect) => {
  try {
    const signal = AbortSignal.timeout(2500);
    let url = new URL(value);
    for (let hop = 0; hop <= maxRedirects; hop += 1) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- each address comes from the previous response.
      const address = await publicAddress(url);
      if (address === null) {
        return null;
      }
      // oxlint-disable-next-line eslint/no-await-in-loop -- each address comes from the previous response.
      const response = await request(url, address, signal);
      const type = response.headers.get("content-type")?.toLowerCase();
      if (response.ok && type?.startsWith("text/html") === true) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- the last response ends the loop.
        const html = await boundedHtml(response);
        return html === null ? null : { html, url: url.href };
      }
      // oxlint-disable-next-line eslint/no-await-in-loop -- the unread body must be released before the next hop.
      await response.body?.cancel();
      const location = response.headers.get("location");
      if (!redirectStatuses.has(response.status) || location === null) {
        return null;
      }
      const next = new URL(location, url);
      if (url.protocol === "https:" && next.protocol !== "https:") {
        return null;
      }
      url = next;
    }
    return null;
  } catch {
    return null;
  }
};
