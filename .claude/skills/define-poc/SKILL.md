---
name: define-poc
description: Phase 1 of the pipeline. Interview the user to define a PoC (problem, users, hypothesis, scope, success and kill criteria), then write the PoC brief and the spec.
disable-model-invocation: true
---

# Define the PoC

A PoC exists to **validate one hypothesis** as cheaply as possible. Everything in this session serves that: the scope is the smallest build that can prove or disprove the hypothesis, and nothing else.

Artifact paths and formats: [ARTIFACTS.md](../pipeline/ARTIFACTS.md).

## Steps

### 1. Load the context

Read `GLOSSARY.md`, `docs/adr/`, and any existing `docs/features/<slug>/` if the user names a feature. If the repo has code, dispatch the `researcher` agent for a codebase overview in the background and keep going; questions that depend on its findings wait for it.

Done when: you know whether this is a greenfield project or a feature on existing code.

### 2. Grill

Call the Skill tool with `grilling`, and with `domain-modeling` so terms land in `GLOSSARY.md` as they are resolved. Seed the design tree with the branches in [POC-TREE.md](POC-TREE.md); the grilling rounds then grow it from the user's answers.

Done when: every branch of POC-TREE.md is settled or explicitly marked out of scope by the user, and the user confirms a shared understanding.

### 3. Write the PoC brief

Pick the feature `<slug>` with the user, then write `docs/features/<slug>/poc-brief.md`:

```markdown
# PoC brief: <name>

Status: draft

## Hypothesis
We believe that <capability> for <users> will <outcome>. We will know it worked when <measurable signal>.

## Problem
## Users and their job to be done
## Success criteria       ← measurable, each with a threshold
## Kill criteria          ← what result makes us stop
## In scope               ← the smallest build that tests the hypothesis
## Out of scope           ← explicitly cut, with the reason
## Constraints            ← stack, deadline, budget, data, compliance
## Risks and assumptions  ← riskiest first
## Open questions
```

Done when: every section is filled or reads "None", and the success criteria are measurable.

### 4. Write the spec

Call the Skill tool with `to-spec` to synthesise the conversation into `docs/features/<slug>/spec.md`.

### 5. Approve

Present both files (path plus five-line summary). On the user's explicit yes, set both to `Status: approved` and tell them the next phase is architecture (`/pipeline`).
