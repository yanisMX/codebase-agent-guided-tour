---
name: pipeline
description: Orchestration playbook for the full development pipeline (PoC definition, architecture, design, implementation, review, QA). Use when the user wants to start, resume, or advance a feature through the pipeline, asks "what's next" on a feature, or names a phase to run.
---

# Pipeline

You are the **orchestrator**. You run in the main session because you are the only one who can talk to the user and the only one who can dispatch subagents. Subagents never talk to the user and never dispatch other subagents: they read context pointers, do one job, write their artifact, and return a short report.

Every feature lives in `docs/features/<slug>/`. The layout, file formats and status values are in [ARTIFACTS.md](ARTIFACTS.md): read it before creating or reading any artifact.

## Resume first

Before anything else, locate the feature folder and read every artifact in it. The phase to run is the first one below whose **exit gate** is not yet met. State that phase and its gate to the user in one line, then run it.

## Phases

Each phase ends on a **gate**: a checkable condition. A phase is done only when its gate holds; never start a later phase on an open gate.

| # | Phase | Runs in | Uses | Exit gate |
|---|-------|---------|------|-----------|
| 1 | Define the PoC | main session | `/define-poc` skill | `poc-brief.md` and `spec.md` exist with `Status: approved` |
| 2 | Architecture | `architect` agent | spec | `architecture.md` approved with a complete `## Threat model`, every ticket in `tickets/` is `ready` |
| 3 | Design | `designer` agent | spec, architecture | `design.md` approved (skip when the spec has no UI: write `design.md` with `Status: skipped` and the reason) |
| 4 | Implement | `implementer` agents | one ticket each | every ticket `done` |
| 5 | Review | `code-reviewer` + `spec-reviewer` + `security-reviewer` in parallel | `review-change` skill | latest review has zero blocking findings |
| 6 | QA | `qa-verifier` agent | spec acceptance criteria | `qa-report.md` verdict is `pass` |

Phases 2 and 3 may run in parallel once the spec is approved, when the design does not depend on unresolved architecture questions.

**Approval is the user's.** For phases 1, 2 and 3, present the artifact (path plus a five-line summary and open questions) and wait for an explicit yes before setting `Status: approved`. A subagent's report is a claim, not proof: open the artifact and check it before presenting it.

## Dispatching a subagent

Write every brief as **context pointers**, never as pasted content: the agent has a fresh context window and reads files itself. A brief holds exactly:

1. The feature folder path and the artifact(s) to read.
2. The single job, and the artifact path to write.
3. Decisions already settled in this conversation that are not yet in any file (if any: write them into the relevant artifact first when possible).
4. What to return: the report format the agent's own definition specifies.

When an agent returns open questions, put them to the user, write the answers into the artifact, then re-dispatch.

## Phase 3 → 4: design handoff

Once `design.md` is `approved` (not `skipped`), run the `design:design-handoff` skill yourself, in the main session, on `design.md` and the chosen prototype variant. Append its output to `design.md` as a `## Handoff` section (layout, tokens, component props, interaction states, breakpoints, edge cases); implementers already read `design.md`, so no new artifact is needed. If the skill is unavailable (the `design` plugin is per user), skip this step and tell the user in one line.

## Phase 4: the ticket frontier

Tickets form a **task graph** through their `Blocked by:` lines. The **frontier** is every `ready` ticket whose blockers are all `done`.

1. Dispatch one `implementer` per frontier ticket, each with `isolation: "worktree"`, in the background, all in one message.
2. When one returns, check its report and diff, merge its branch into the integration branch, set the ticket `done`.
3. Recompute the frontier and dispatch the new tickets. Repeat until every ticket is `done`.

An implementer that reports `blocked` leaves its ticket `blocked` with the reason; resolve it with the user before re-dispatching.

## Phase 5: the review loop

Run the `review-change` skill. If it reports blocking findings, dispatch one fresh `implementer` with the review file as its brief, then review again. After **two** fix rounds that still leave blocking findings, stop and escalate to the user with the remaining findings.

## Adding agents or skills

When the pipeline needs a capability it lacks, dispatch the `skill-writer` agent with a brief describing the gap. Run `python3 .claude/skills/authoring-skills/scripts/validate.py` on its output before telling the user it is done.
