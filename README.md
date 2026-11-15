# Agent baseline

Une base de **skills** et de **subagents** Claude Code pour mener une feature de l'idée jusqu'au code vérifié, en suivant les pratiques de rédaction d'Anthropic et les skills de [Matt Pocock](https://github.com/mattpocock/skills).

## Principe

```mermaid
flowchart LR
    U((Toi)) <--> O[Orchestrateur<br/>session principale]
    O -- "/define-poc<br/>(grilling)" --> P1[poc-brief.md<br/>spec.md]
    O --> A[architect] --> P2[architecture.md<br/>tickets/]
    O --> D[designer] --> P3[design.md<br/>prototypes]
    O --> I1[implementer #1] & I2[implementer #2]
    I1 & I2 --> R1[code-reviewer] & R2[spec-reviewer] & R3[security-reviewer]
    R1 & R2 & R3 --> Q[qa-verifier] --> P6[qa-report.md]
    O -.-> SW[skill-writer]
    O -.-> RS[researcher]
```

- **La session principale est l'orchestrateur.** Elle seule peut dialoguer avec toi et lancer des subagents.
- **Les phases interactives sont des skills** (définition du PoC, validation de la spec et des tickets) : un subagent ne peut pas te poser de questions.
- **Les phases autonomes sont des agents** : contexte neuf, outils minimaux, un seul livrable, un rapport court.
- **Chaque phase se termine par une gate** vérifiable, et c'est toi qui valides les phases 1 à 3.
- Tous les livrables d'une feature vivent dans `docs/features/<slug>/`.

## Démarrer

```bash
git init
```

(le pipeline utilise des branches et des worktrees pour paralléliser les tickets), puis dans Claude Code :

1. `/define-poc` : l'agent te cuisine en rondes de questions (avec ses recommandations) jusqu'à ce que le besoin soit clair, puis écrit `poc-brief.md` et `spec.md`.
2. « Continue le pipeline » : l'orchestrateur lit l'état de la feature et lance la phase suivante.

## Les phases

| # | Phase | Qui | Livrable | Gate |
|---|-------|-----|----------|------|
| 0 | Créer un skill/agent | `skill-writer` | `.claude/…` | validateur vert |
| 1 | Définir le PoC | toi + `/define-poc` | `poc-brief.md`, `spec.md` | approuvés par toi |
| 2 | Architecture | `architect` | `architecture.md` (avec threat model), `tickets/` | approuvés par toi |
| 3 | Design | `designer` | `design.md` | approuvé par toi (ou `skipped`) |
| 4 | Code | `implementer` × N | branches, commits | tous les tickets `done` |
| 5 | Review | `code-reviewer` ∥ `spec-reviewer` ∥ `security-reviewer` | `reviews/NN-review.md` | zéro finding bloquant (2 boucles max) |
| 6 | QA | `qa-verifier` | `qa-report.md` | `pass` |

## Structure

```
CLAUDE.md                         ← rôle d'orchestrateur + catalogue
.claude/
├── agents/                       ← 9 subagents
└── skills/
    ├── pipeline/                 ← playbook + ARTIFACTS.md (formats)
    ├── define-poc/               ← phase 1 + arbre de décision du PoC
    ├── authoring-skills/         ← checklist Anthropic, templates, validate.py
    └── …                         ← skills de Matt Pocock (vendored / adaptés)
```

## Ajouter un agent ou un skill

Demande-le simplement (« il me faut un agent qui gère les migrations de BDD ») : l'orchestrateur délègue au `skill-writer`, qui suit la checklist (gap, 3 evals, choix du conteneur, template, élagage, validateur) puis met à jour le catalogue de `CLAUDE.md`. Vérification manuelle :

```bash
python3 .claude/skills/authoring-skills/scripts/validate.py
```

## Personnaliser

- **Modèles** : champ `model:` de chaque agent (`haiku` pour `researcher`, `opus` pour `architect`, `code-reviewer`, `security-reviewer`, `skill-writer`, `sonnet` ailleurs).
- **Emplacement des livrables** : `.claude/skills/pipeline/ARTIFACTS.md` est l'unique source de vérité.
- **Mise à jour des skills de Matt Pocock** : ils sont copiés (pas liés). Pour suivre ses évolutions, compare avec son dépôt ou installe son plugin à la place des copies (pas les deux, sinon doublons).
