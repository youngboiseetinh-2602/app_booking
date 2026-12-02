---
name: ui-ux-react
description: Establish a standalone React design system and interaction conventions for a new product or inconsistent interface. Use for design tokens, UX flows, component states and responsive patterns.
---
# UI/UX design system

## Establish the system
- Audit existing tokens and components; extend them instead of creating competing conventions.
- Define semantic color roles: canvas, surface, text, muted text, border, accent, on-accent, success, warning, danger and focus. Verify contrast for actual combinations.
- Specify typography roles, spacing scale, radius, elevation, content widths and responsive behavior. Prefer CSS custom properties or existing theme configuration.
- Use an 8px-based spacing rhythm with 4px increments as a starting point, not a mandatory replacement of an existing system.
- Record new design decisions in `docs/DESIGN.md` only when a persistent design system is useful.

## Interaction patterns
- Navigation: clear current location, meaningful labels, keyboard support; collapse only when space requires it.
- Forms: visible labels, required-field semantics, contextual help and actionable validation. Preserve user-entered data on recoverable failures.
- Data screens: meaningful headings, filters, sorting and pagination when needed. Provide a responsive table strategy and informative empty states.
- Feedback: distinct loading, disabled, error, success and retry states. Prevent accidental duplicate submissions.
- Dialogs: use accessible primitives; move and restore focus, support Escape where appropriate, and clearly label destructive actions.
- Use progressive disclosure to reduce clutter without hiding critical actions.

## Review
Check the primary journey from start to finish, including errors. Verify focus visibility, touch targets, color contrast, small viewport layouts and readable content. Report gaps instead of inventing missing business rules.
