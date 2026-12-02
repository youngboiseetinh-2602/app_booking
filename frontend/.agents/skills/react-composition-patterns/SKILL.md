---
name: react-composition-patterns
description: Design composable React components and maintainable feature architecture. Use for reusable UI, complex component APIs, shared layouts and refactoring component trees.
---
# React composition patterns

- Start with a concrete use case; extract abstractions when multiple real consumers share behavior or markup.
- Prefer composition using children and named slots over many unrelated boolean props. Use explicit variants or separate components for meaningfully different behavior.
- Use controlled components for parent-owned state; allow uncontrolled behavior only where it simplifies callers and document the contract.
- Keep state near its consumers. Lift state to the nearest shared owner when needed; use context for coherent shared dependencies, not as a universal store.
- For compound components, expose a small typed API and enforce provider invariants. Reuse accessible primitives before reimplementing focus management or keyboard interaction.
- Separate feature-specific data and workflows from general-purpose UI. Custom hooks should encapsulate reusable behavior, not conceal unrelated responsibilities.
- Organize by feature when it improves navigation; keep shared components genuinely shared. Avoid circular dependencies and premature barrel files.
- Preserve public behavior during refactors; add focused tests and keep component names and props clear.
