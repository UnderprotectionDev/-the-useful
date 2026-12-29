import { agentScopeLength, listedSuccessors } from "@/features/items/schemas";
import type { ItemSuccessor } from "@/features/items/schemas";

export const agentSuccessorGuidance =
  "Read the successors by ID and compare their scope with the task. Treat agent-origin links as recommendations from their Agent connections. Reserve user attribution for links recorded by the user. If a conflict affects the outcome, ask the user.";

export const agentSuccessorSummaryGuidance = `supersededBy names up to ${listedSuccessors} Items that replace an Item and supersededByCount counts all of them. ${agentSuccessorGuidance}`;

// The cut never leaves half of a surrogate pair behind.
export const asAgentSuccessor = (successor: ItemSuccessor): ItemSuccessor => ({
  ...successor,
  scope:
    successor.scope
      ?.slice(0, agentScopeLength)
      .replace(/[\uD800-\uDBFF]$/u, "") ?? null,
});

export const asAgentSummary = <T extends { supersededBy: ItemSuccessor[] }>(
  entry: T
) => ({ ...entry, supersededBy: entry.supersededBy.map(asAgentSuccessor) });
