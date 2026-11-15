# Codebase navigator

Helps a junior developer understand the architecture of an unfamiliar open-source repository well enough to start contributing.

## Language

**Contributor**:
A junior developer who wants to make a first contribution to an open-source repository they have never read.
_Avoid_: user, newcomer, learner

**Guided tour**:
An ordered reading path of 5 to 10 tour steps (at least 3 for a repository with fewer than 5 source files) through one repository, from its entry point to its core, generated for a Contributor.
_Avoid_: walkthrough, map, summary

**Tour step**:
One stop of a guided tour: a single source file, its role in the architecture, and why it is read at that point of the tour.
_Avoid_: card, node, item

**Source file**:
A file written by the repository's authors. Dependencies, lockfiles, build output, generated files and test files (`*.test.*`, `*.spec.*`, `__tests__/`) are not source files and are never counted or analysed.
_Avoid_: file (when counting or limiting)
