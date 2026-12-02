# React frontend project instructions

## Scope and stack
- Inspect package.json, lockfile, existing structure and requirements before changing anything. Follow the installed stack; for a new project default to React + TypeScript + Vite.
- Use existing routing, styling, component and request libraries. Do not install Tailwind, shadcn/ui, React Router or a state library without a demonstrated need or approval.
- This is a React SPA; do not introduce Next.js server components, routing or server actions.

## Skills
Read the applicable SKILL.md in `.agents/skills/` before working:
- `frontend-design`: implement or redesign screens.
- `ui-ux-react`: establish visual tokens and interaction patterns.
- `react-best-practices`: implementation and performance review.
- `react-composition-patterns`: component APIs and feature architecture.
- `web-design-guidelines`: final UX, responsiveness and accessibility audit.

## Engineering rules
- Use strict TypeScript, explicit public interfaces and typed API contracts; avoid `any` and unsafe assertions.
- Prefer feature-oriented modules, small components, pure rendering and reusable hooks. Keep transport logic separate from UI when appropriate.
- Use existing design tokens. Maintain accessible semantic markup and predictable keyboard interaction.
- Implement loading, empty, success, validation and failure states for applicable flows. Do not invent endpoints or present mock data as real. Never expose secrets through client environment variables.
- Preserve existing functionality and avoid unrelated changes. Do not overwrite user edits.

## Workflow and acceptance
1. Inspect the repository and identify affected routes, components and data contracts.
2. Select the relevant skills; reuse an existing design system or establish a consistent visual direction.
3. Implement the smallest coherent change. Check mobile, tablet and desktop behavior.
4. Run the project's available lint, typecheck, test and build commands using its package manager. When a browser is available, inspect the rendered UI and interactions.
5. Fix issues introduced by the change. Report files changed, checks actually run, and unresolved limitations; never claim an unrun check passed.
