---
name: react-best-practices
description: Implement and review maintainable React and TypeScript SPA code, hooks, data fetching, rendering and runtime performance. Use for new features, refactors and performance reviews.
---
# React SPA best practices

## Correctness
- Render pure components. Keep state minimal and derive values during render when feasible instead of synchronizing duplicate state with effects.
- Call hooks unconditionally at the top level. Follow exhaustive-deps; do not silence it to hide stale closures. Clean up subscriptions and cancel or ignore stale requests.
- Use stable domain identifiers as list keys for dynamic data. Never mutate props or React state.
- Prefer explicit TypeScript types at public boundaries, discriminated unions for mutually exclusive states, and runtime validation at untrusted API boundaries.

## Data and performance
- Use the project's request/cache conventions. Start independent requests concurrently where safe; avoid unnecessary sequential waterfalls.
- Represent request states explicitly. Avoid stale results when parameters change; handle HTTP and network errors.
- Do not fetch in each child when a shared route or cache can provide the data. Avoid redundant state and network requests.
- Keep frequently changing state local. Measure before adding memoization; use it for demonstrated expensive calculations or meaningful stable prop boundaries.
- Consider route-level lazy loading, tree-shakeable imports, and efficient images when appropriate. Do not add complexity for hypothetical performance gains.

## API and testing
- Keep credentials out of browser bundles; client-side route guards are UX, not server authorization.
- Use actual backend contracts and existing auth flows. Distinguish client validation from server validation.
- Test user-visible behavior, error cases and boundary conditions using existing test tools. Run available lint, typecheck and build scripts.
