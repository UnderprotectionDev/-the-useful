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
const boundedHtml = async (response: Response) => {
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
      size += value.byteLength;
      if (size > maxBytes) {
        return null;
      }
      html += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
};

// Connect to the checked IPv4 address, not a re-resolved hostname.
// HTTPS still verifies the original hostname; never forward credentials or redirects.
export const fetchPublicHtml = async (value: string) => {
  try {
    const url = new URL(value);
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
    if (address === undefined || !addresses.every(publicIPv4)) {
      return null;
    }
    const target = new URL(url);
    target.hostname = address;
    const response = await fetch(target, {
      headers: { Host: url.host, Accept: "text/html" },
      tls: { serverName: url.hostname, rejectUnauthorized: true },
      redirect: "manual",
      proxy: false,
      signal: AbortSignal.timeout(2500),
    });
    if (
      !response.ok ||
      response.headers
        .get("content-type")
        ?.toLowerCase()
        .startsWith("text/html") !== true
    ) {
      await response.body?.cancel();
      return null;
    }
    return await boundedHtml(response);
  } catch {
    return null;
  }
};
