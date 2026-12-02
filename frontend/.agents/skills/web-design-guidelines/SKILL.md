---
name: web-design-guidelines
description: Audit React web UI for usability, accessibility, responsiveness, forms and interaction quality. Use before completing frontend changes or when reviewing a rendered website.
---
# Web UI review checklist

## Accessibility and interactions
- Use semantic headings, landmarks, links and buttons; all interactive elements must be keyboard operable with visible focus.
- Label form fields and icon-only controls. Associate error messages with fields, and announce important dynamic status changes appropriately.
- Check contrast against WCAG AA targets (normally 4.5:1 for regular text, 3:1 for large text and relevant non-text UI indicators). Do not communicate meaning by color alone.
- Prefer generous touch targets; check WCAG 2.2 target-size requirements and exceptions. Support reduced motion and browser zoom.

## Layout and content
- Inspect mobile, tablet and desktop widths; check wrapping, clipping, overflow, fixed elements and long localized content.
- Provide usable responsive tables, stable image sizing, logical reading order, and clear visual hierarchy.
- Use concise actionable labels, meaningful alternative text for informative images, and empty alt text for decorative images.
- Ensure loading, empty, failure and disabled states are distinguishable. Avoid misleading fake progress or silent errors.

## Verification
- Inspect the actual rendered page when browser tooling is available; navigate with keyboard and test key flows including invalid input and failure recovery.
- Run existing automated checks if available. Do not claim full accessibility conformance from automated checks alone.
- Report findings with severity, file/component and concrete fix; fix in-scope issues before handoff. State which checks were not run.
