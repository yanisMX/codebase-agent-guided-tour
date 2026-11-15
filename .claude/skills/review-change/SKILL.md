---
name: review-change
description: Three-axis review of a change since a fixed point (commit, branch, merge-base) by dispatching the code-reviewer, spec-reviewer and security-reviewer agents in parallel, then writing a review file. Use in phase 5 of the pipeline, or when the user asks to review a branch, a PR, or work since X.
---

<!-- Adapted from mattpocock/skills (MIT), engineering/code-review. Axes split into three project agents. -->

Three axes, reviewed by three agents with separate fresh contexts so one axis cannot mask another:

- **Standards** (`code-reviewer`): correctness, documented coding standards, code smells.
- **Spec** (`spec-reviewer`): does the change implement what `spec.md` and the tickets asked, no more, no less.
- **Security** (`security-reviewer`): can an attacker get past a control of the threat model in `architecture.md`.

Code that follows every standard but builds the wrong thing passes Standards and fails Spec; code that builds the right thing well can still leak the API key. That is why the three reports stay separate.

Claude Code's built-in `/security-review` command is a complementary generic pass the user can run; it does not know this project's threat model and does not replace the Security axis.

## Process

### 1. Pin the fixed point

Use what the user or pipeline gave (integration branch base, `main`, a SHA). If none, ask. Verify it with `git rev-parse <ref>` and check that `git diff <ref>...HEAD` is non-empty: a bad ref or empty diff fails here, not inside three agents.

### 2. Gather the pointers

- Diff command: `git diff <ref>...HEAD`, commit list: `git log <ref>..HEAD --oneline`
- Spec: `docs/features/<slug>/spec.md` and `tickets/`
- Threat model: `docs/features/<slug>/architecture.md`
- Standards sources: every file documenting how code is written (`CLAUDE.md`, `CONTRIBUTING.md`, `CODING_STANDARDS.md`, linter configs, ADRs)

### 3. Dispatch the three agents in one message

Brief each with the diff command, the commit list, and its own sources (standards files for `code-reviewer`, spec and ticket paths for `spec-reviewer`, the `architecture.md` path for `security-reviewer`). If there is no spec, skip `spec-reviewer` and say so in the review. `security-reviewer` always runs; without `architecture.md` it reviews against its catalog.

### 4. Write the review

Write `docs/features/<slug>/reviews/NN-review.md` (format in [ARTIFACTS.md](../pipeline/ARTIFACTS.md)) with the three reports verbatim under `## Standards`, `## Spec` and `## Security`. Do not merge or rerank across axes. `Status: blocking` if any finding is blocking, otherwise `clean`.

Report to the user: findings per axis and the worst issue within each axis.
