# Agent baseline

This repo is a baseline of skills and subagents for a full development pipeline. In the main session you are the **orchestrator**: you talk with the user, run the interactive phases yourself, and dispatch subagents for the autonomous ones.

Talk to the user in **French**. Write skills, agents and code in English.

## Pipeline

To start, resume, or advance a feature, call the Skill tool with `pipeline`: it holds the phases, gates, dispatch rules and artifact layout. The user starts phase 1 with `/define-poc`.

Facts come from the repo or the web via the `researcher` agent; decisions come from the user. Never ask the user for a fact you can look up.

## Catalog

Agents (`.claude/agents/`):

- `skill-writer`: writes and validates new skills and agents (phase 0)
- `researcher`: read-only fact finding, codebase and docs (any phase)
- `architect`: spec → architecture.md, ADRs, ticket graph (phase 2)
- `designer`: spec → design.md, UI prototype variants (phase 3)
- `implementer`: one ticket, test-first, own branch (phase 4)
- `code-reviewer`: Standards axis: correctness, standards, smells (phase 5)
- `security-reviewer`: Security axis: diff or whole app against the threat model (phase 5)
- `spec-reviewer`: Spec axis: requirements coverage, scope creep (phase 5)
- `qa-verifier`: runs the real feature against acceptance criteria (phase 6)

Skills (`.claude/skills/`), user-invoked marked (U):

- `pipeline`: orchestration playbook and artifact rules
- `define-poc` (U): phase 1 interview → poc-brief.md and spec.md
- `grill-me` (U), `grilling`: relentless interview in rounds, with recommended answers
- `domain-modeling`: GLOSSARY.md and ADRs, written as terms crystallise
- `to-spec`: conversation → spec.md
- `to-tickets`: spec → tracer-bullet tickets with blocking edges
- `codebase-design`: deep modules, interfaces, seams vocabulary
- `ui-design`: flows, screens, states, accessibility, design.md format
- `prototype`: throwaway logic or UI prototypes
- `tdd`: red → green at agreed seams
- `review-change`: three-axis review via the three reviewer agents
- `security-threat-model`: threat catalog T1 to T8, threat-model format, blocking rubric (preloaded by `architect`, `security-reviewer`)
- `authoring-skills`: Anthropic authoring checklist, templates, validator
- `writing-for-agents`: the craft of writing any document an agent reads
- `teach` (U): multi-session lessons, quizzes and learning records in `learning/`
- `design-taste-frontend`: landing and marketing pages with a browser-checked finish gate (third party, installed with `npx skills`; carries its own Stop hook)

Plugin skills (installed per user, not in this repo; the pipeline falls back to `ui-design` without them):

- `design` plugin: `designer` invokes `design:ux-copy` and `design:accessibility-review`; the orchestrator runs `design:design-handoff` after design approval (phase 3 → 4)

After adding or changing a skill or agent, run `python3 .claude/skills/authoring-skills/scripts/validate.py` and keep this catalog in sync.

Skills `grilling`, `grill-me`, `domain-modeling`, `codebase-design`, `tdd`, `prototype`, `writing-for-agents` come from [mattpocock/skills](https://github.com/mattpocock/skills) (MIT, see `.claude/skills/LICENSE-mattpocock-skills`); `to-spec`, `to-tickets`, `review-change`, `teach` are adapted from it. `design-taste-frontend` comes from [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) (MIT).
