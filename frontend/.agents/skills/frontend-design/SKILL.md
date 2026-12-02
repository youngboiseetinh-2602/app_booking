---
name: frontend-design
description: Design and implement distinctive, coherent React interfaces, including dashboards, landing pages, forms, and application screens. Use when creating or redesigning UI.
---
# Frontend design for React

## Process
1. Identify the audience, primary task, information density, brand and constraints. Inspect existing screens and shared components first.
2. Choose one visual direction appropriate to the product (e.g. restrained enterprise, editorial, utilitarian dashboard). Do not impose a trendy style at the expense of usability.
3. Establish a hierarchy of titles, supporting content and actions; choose layout, spacing, typography, colors and image treatment deliberately.
4. Build with the existing stack and design tokens. Use native elements and reusable components. Preserve functional behavior.
5. Inspect the rendered output at representative widths, correct overflow and alignment, and test meaningful interactions.

## Visual rules
- One clear primary action per task area; secondary actions are visibly subordinate.
- Avoid arbitrary gradients, glass effects, excessive pill shapes, repeated decorative cards, and meaningless illustrations. Use these only when appropriate to the visual concept.
- Use a consistent spacing rhythm, readable type scale, intentional whitespace, and a limited semantic palette.
- Prefer real product content when available. Use clearly labeled placeholders otherwise. Never fabricate testimonials, metrics or customer logos.
- Use icons from an existing icon set consistently; give icon-only controls an accessible name.
- Design responsive navigation, tables, forms and overlays rather than merely shrinking desktop layouts.
- Motion must communicate a state change or hierarchy; respect reduced motion preferences.

## Deliverable
Implement working screens, not just a design description. Include states and any relevant tests; report visual checks that could not be performed.
