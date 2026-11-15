# Pipeline artifacts

Single source of truth for where pipeline artifacts live and what shape they take. Every agent and skill in the pipeline points here.

## Layout

```
GLOSSARY.md                      ← domain language (domain-modeling skill)
docs/
├── adr/NNNN-<slug>.md           ← architecture decisions (domain-modeling skill)
└── features/<slug>/
    ├── poc-brief.md             ← phase 1: the problem and the hypothesis
    ├── spec.md                  ← phase 1: what to build (to-spec skill)
    ├── architecture.md          ← phase 2: how to build it, with its threat model (architect)
    ├── design.md                ← phase 3: what it looks like (designer)
    ├── tickets/NN-<slug>.md     ← phase 2: the task graph (to-tickets skill)
    ├── reviews/NN-review.md     ← phase 5: one file per review round
    └── qa-report.md             ← phase 6: acceptance verdict
```

`<slug>` is kebab-case, short, and chosen once in phase 1. Create files lazily: only when there is something to write.

## Status line

Every artifact starts with a title line and then a `Status:` line. Allowed values:

| Artifact | Values |
|----------|--------|
| poc-brief, spec, architecture, design | `draft` → `approved` (design may also be `skipped`) |
| ticket | `draft` → `ready` → `in-progress` → `done`, or `blocked` |
| review | `blocking` or `clean` |
| qa-report | `pass` or `fail` |

Only the orchestrator sets `approved`, and only after the user said yes. Agents write `draft`.

## Ticket file

```markdown
# NN: <title>

Status: ready
Blocked by: NN, NN            ← or "None"
Spec stories: 3, 4, 7         ← user story numbers from spec.md

## What to build
End-to-end behaviour this ticket makes work, from the user's perspective.

## Acceptance criteria
- [ ] Criterion, observable from outside the code

## Seams under test
The public interface(s) the tests go through, agreed in architecture.md.

## Notes
(Implementer appends: branch name, decisions taken, follow-ups.)
```

## Agent report

Every subagent ends with this report, and nothing longer than it needs to be:

```markdown
**Result:** done | blocked | needs-input
**Wrote:** <paths>
**Summary:** 3 to 5 lines.
**Open questions:** numbered, each with a recommended answer (or "None").
```

## Review file

```markdown
# Review NN

Status: blocking | clean
Fixed point: <ref>

## Standards
(code-reviewer findings, verbatim)

## Spec
(spec-reviewer findings, verbatim)

## Security
(security-reviewer findings, verbatim)

## Summary
Findings per axis, worst issue per axis.
```

A finding is **blocking** when it is a correctness bug, a documented-standard violation marked hard, a missing/wrong spec requirement, or a security finding blocking under the rubric of the `security-threat-model` skill. Smells, scope notes and defense-in-depth hardening are non-blocking.
