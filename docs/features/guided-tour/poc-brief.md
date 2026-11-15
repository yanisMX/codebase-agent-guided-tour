# PoC brief: Guided tour

Status: approved

## Hypothesis

We believe that an AI-generated **guided tour** of an unfamiliar repository, from its entry point to its core, will let a junior **Contributor** find which file to change for a good first issue in under 15 minutes instead of giving up. We will know it worked when the Contributor succeeds on at least 2 of 3 unfamiliar open-source repositories.

The riskiest belief is **feasibility of quality**: that the model produces a tour that is accurate (every cited file exists, the reading order makes sense) on real repositories, within the cost budget.

## Problem

Junior developers who want to contribute to open source get lost in a codebase's architecture. They spend time and energy opening component after component without building a mental model, and most of the time they give up before contributing.

## Users and their job to be done

- **Primary user**: a junior Contributor (the product owner first, as dogfooding).
- **Job to be done**: "I found an open-source project I want to contribute to; show me where to start reading and how the pieces fit, so I can find the file to change for a good first issue."

## Success criteria

- On at least **2 of 3** unfamiliar public repositories picked by the product owner, they identify the file to change for a good first issue in **under 15 minutes** after reading the tour.
- **100%** of tour steps name a source file that exists in the analysed archive (checked automatically).
- Cost per uncached analysis **≤ $0.30**, measured from API usage (raised from $0.20 by the owner on 2026-11-15: the conservative pre-check refused a 189-file repository that really costs $0.11).
- The PoC is **deployed publicly** within **2 days**.

## Kill criteria

- Fewer than 2 of 3 repositories succeed: the guided-tour approach is revisited before building anything else.
- Tours cannot be made accurate (hallucinated files or a nonsensical order on most test repos) within the budget, even after one round of prompt and pipeline iteration.

## In scope

- Paste a public GitHub repository URL, get a guided tour of 5 to 10 tour steps; each step shows a source file, its role, why to read it now, and the file's code beside the explanation.
- Accepted repositories: public, TypeScript/JavaScript, analysing only `src/`, `app/` and `lib/`, at most **200 source files** across them. Repositories with none of these folders, or above the limit, are refused with a clear message.
- The repository is downloaded as a **single archive**.
- Analysis pipeline: static analysis (tree, imports, `package.json`, entry points) without AI, per-file summaries with **Claude Haiku 5.5**, tour composition with **Claude Sonnet 5.5**.
- Cost controls: token-count pre-check that refuses analyses above $0.30, capped output tokens, cache per repository and commit, daily rate limit per IP, hard monthly cap of 10 € in the Anthropic console.
- A small automatic **evaluation** of tour quality on known repositories.
- Two screens, polished: a landing page (with the URL field) and the tour page. shadcn/ui, responsive, dark mode, accessible (keyboard, contrast), English.
- A threat model from architecture onwards and a security review axis.

## Out of scope

- User accounts and login: costs a day and brings personal data; first feature after the PoC.
- Private repositories: sensitive code; requires GitHub OAuth.
- Languages other than TS/JS: one ecosystem keeps the static analysis reliable.
- Interactive dependency graph and Q&A chat: the tour answers "where do I start" on its own; both come after the PoC.
- French interface: open source and the portfolio audience are English-speaking.
- Folders other than `src/`, `app/`, `lib/` (monorepo `packages/*`): later widening.

## Constraints

- Stack: modern, Next.js and shadcn/ui expected; final choices by the architect.
- Deadline: deployed in **2 days**.
- Budget: free service; Anthropic API on the owner's key, ≤ $0.30 per analysis, 10 €/month hard cap; free hosting tier.
- Data: no personal data stored; only public repository content and cached tours.
- Quality bar: seed of the real product. The analysis core and the interface are built properly and tested; everything else is minimal.

## Risks and assumptions

1. **Tour accuracy** (riskiest): hallucinated files or a poor reading order. Mitigation: validate every cited file against the archive listing; automatic evaluation.
2. **Analysis duration** vs the hosting platform's function time limit. Spike first.
3. **GitHub API limits**: single archive download per analysis, cache by commit.
4. **Cost overrun**: 3-step pipeline, pre-check, caps, cache. Estimate $0.10 to $0.18 per analysis, to be measured.
5. **Prompt injection** from repository content, and other threats listed in the threat model.
6. Assumption: enough beginner-friendly repositories have their code under `src/`, `app/` or `lib/` within 200 source files.

## Open questions

None.
