---
name: ui-design
description: Reference for designing a feature's user interface and writing design.md: user flows, screens, states, design tokens, accessibility. Use when designing UI or UX for a spec, choosing a visual direction, or reviewing an interface for missing states or accessibility gaps.
---

# UI design

Design starts from the **job to be done** in `poc-brief.md` and the user stories in `spec.md`, never from a screen. Every screen exists because a story needs it.

## Design order

1. **Flows**: for each user story, the path through the interface (entry point, steps, exit). Mermaid flowcharts are fine.
2. **Screens**: one entry per screen: purpose, the stories it serves, its information hierarchy (what the eye hits first, second, third), its primary action.
3. **States**: every screen and component lists its states from the checklist below.
4. **Visual direction**: reuse the project's existing design system and component library when there is one; only define tokens when there is none.
5. **Open choices**: when the right layout is genuinely unclear, call the Skill tool with `prototype` (UI branch) and build 3 structurally different variants rather than guessing.

## State checklist

Each screen covers every state that applies: **empty**, **loading**, **partial** (some data), **ideal**, **error** (with recovery action), **offline** or **slow**, **permission denied**, **first use** (onboarding), and **destructive confirmation** for irreversible actions.

## Accessibility baseline

- WCAG 2.2 AA contrast: 4.5:1 body text, 3:1 large text and UI components
- Every action reachable by keyboard, visible focus, logical tab order
- Touch targets at least 24×24 CSS px (44 recommended on mobile)
- Labels on every input; errors announced and tied to their field
- Information never carried by colour alone
- Respects `prefers-reduced-motion` and `prefers-color-scheme`

## design.md format

```markdown
# Design: <name>

Status: draft

## Principles        ← 3 to 5, specific to this feature
## Flows             ← one per user story (or group)
## Screens           ← purpose, stories, hierarchy, primary action, states
## Components        ← new or modified, with their states and props in plain language
## Visual direction  ← existing system reused, or tokens (colour, type scale, spacing, radius)
## Accessibility     ← how the baseline is met, plus feature-specific risks
## Prototype         ← variants built, verdict, branch name (if any)
## Open questions
## Handoff           ← added by the orchestrator after approval (design:design-handoff)
```
