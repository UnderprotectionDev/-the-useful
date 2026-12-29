import { agentScopeLength } from "@/features/items/schemas";
import type { ItemSuccessor } from "@/features/items/schemas";

// The cut never leaves half of a surrogate pair behind.
export const asAgentSuccessor = (successor: ItemSuccessor): ItemSuccessor => ({
  ...successor,
  scope:
    successor.scope
      ?.slice(0, agentScopeLength)
      .replace(/[\uD800-\uDBFF]$/u, "") ?? null,
});
