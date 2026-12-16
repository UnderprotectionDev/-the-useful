# The Useful Parts

## Task context

- Feature work: find the ticket in the [spec index](docs/specs/README.md), read its spec and ticket, and keep implementation within its scope.
- UI work: use the [design map](docs/design/README.md) to find the screen docs covering the current ticket.
- Before implementation, including refactors and dependency changes, map each affected responsibility to the applicable [Tech Stack](docs/TECH-STACK.md) decision, even when the ticket names no library. Use the primary choice. Add a dependency when the ticket first needs it, using the documented version where specified. All shadcn registry components are already installed in `src/components/ui/`; use them before adding UI primitives. Use a conditional alternative only when its documented trigger holds. If a spec requires a capability the documented stack cannot provide, record the new technology, its responsibility and why it is needed in Tech Stack as part of the same change.
- Collection hierarchy, Item state or Agent write permissions: read the matching [ADR](docs/adr/) before changes.
- Architecture, module boundaries, file placement and test layout: follow [Structure](structure.md).
- Domain terminology: use [Glossary](GLOSSARY.md) terms and English UI copy.
- ui-sdk: use it to complement shadcn/Base UI within the [ui-sdk usage boundary](docs/TECH-STACK.md#ui-ve-editör); the boundary and project rules override upstream skill guidance. Before use, read `node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md` and `node_modules/@ui-sdk/react/docs/llms.txt`. For custom primitives, also search the relevant headings in `node_modules/@ui-sdk/react/docs/core.md` and read `rendering.md` there.
- TanStack, Ultracite or other Intent-enabled integrations: run `bun run intent list` and load applicable skills via `bun run intent load <package>#<skill>`. Verify dependency APIs against locked versions.

## Implementation

- Keep routes thin. Use the public API of the component, library or service responsible for the required behavior. Before adding state or custom logic, check what that API already manages and what can be derived from existing data. Implement only the remaining requirement.
- Keep modules feature-local; cross-feature imports use schemas, params or public entry points. Keep shared UI feature-independent.
- Use `@/` for parent imports. Place server-only code in `*.server.*`, `server/` or `db/`; place client-only code in `*.client.*`.
- `src/routeTree.gen.ts` is generated output: change `src/routes/` and let Vite regenerate it.
- Log operational metadata only; exclude secrets, raw user content and payloads.

## Verification

- Set up the verification environment as needed using [README](README.md#verification).
- During implementation and Standards review, trace each changed responsibility through its actual code path to the applicable stack decision. Verify that reads, updates and side effects go through their owner. For added state or custom logic, identify the requirement that existing APIs and derived values do not cover. Fix deviations during implementation. In review, cite the code and decision for each mismatch. For a conditional alternative, identify the condition and the evidence that it applies.
- Before handoff, check every applicable ticket acceptance criterion and run `bun run verify`. Report any failed or unverified checks.
- Implementation (`$implement`, `$implement-spec` only): follow the [implementation report contract](docs/specs/IMPLEMENTATION-REPORT.md) at implementation handoff, after review; deliver a temporary, repo-external `implementation.md`.
- Code review (`$code-review`): use the skill’s own Standards and Spec findings format, including when invoked during implementation. Standalone review produces no implementation report.
