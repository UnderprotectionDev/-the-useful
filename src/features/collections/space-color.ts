const spaceColors = new Map([
  ["Design", "var(--space-orchid)"],
  ["Research", "var(--space-moss)"],
  ["Engineering", "var(--space-cornflower)"],
  ["Product", "var(--space-yellow)"],
  ["AI & Workflows", "var(--space-mint)"],
  ["Writing", "var(--space-apricot)"],
  ["Reading", "var(--space-sky)"],
  ["Gaming", "var(--space-rose)"],
  ["Music", "var(--space-seafoam)"],
]);

export const spaceColor = (name: string) =>
  spaceColors.get(name) ?? "var(--space-periwinkle)";
