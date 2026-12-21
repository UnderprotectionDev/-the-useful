import type { ItemDetail } from "@/features/items/schemas";

const dayFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const shortDayFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

export const formatDay = (value: string) => dayFormat.format(new Date(value));
export const formatShortDay = (value: string) =>
  shortDayFormat.format(new Date(value));

// "2 days ago", "3 hours ago", "just now".
export const formatAgo = (value: string, now = Date.now()) => {
  const seconds = Math.round((new Date(value).getTime() - now) / 1000);
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ["year", 31_536_000],
    ["month", 2_592_000],
    ["week", 604_800],
    ["day", 86_400],
    ["hour", 3600],
    ["minute", 60],
  ];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) {
      return relative.format(Math.round(seconds / size), unit);
    }
  }
  return "just now";
};

// Tags the owner added to an Agent's Item.
export const ownerTags = (detail: ItemDetail) => {
  const agentTags = new Set(detail.agentContributions?.tags);
  return detail.tags.filter((tag) => !agentTags.has(tag));
};

export const originName = (origin: ItemDetail["origin"]) =>
  origin === "user" ? "You" : origin.slice(origin.indexOf(":") + 1);
