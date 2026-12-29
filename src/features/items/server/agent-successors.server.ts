import { agentScopeLength } from "@/features/items/schemas";
import type { ItemSuccessor } from "@/features/items/schemas";

export const agentSuccessorGuidance =
  "Read the successors by ID and compare their scope with the task. Treat agent-origin links as recommendations from their Agent connections. Reserve user attribution for links recorded by the user. If a conflict affects the outcome, ask the user.";

// The cut never leaves half of a surrogate pair behind.
export const asAgentSuccessor = (successor: ItemSuccessor): ItemSuccessor => ({
  ...successor,
  scope:
    successor.scope
      ?.slice(0, agentScopeLength)
      .replace(/[\uD800-\uDBFF]$/u, "") ?? null,
});
