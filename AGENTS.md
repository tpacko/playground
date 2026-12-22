# AGENTS.md

Guidance for AI coding agents (Claude Code, Codex, etc.) working in this repository. `CLAUDE.md` imports this file, so this is the single source of truth.

## Repository layout

This is a playground monorepo for experimenting with different techniques and projects. Each project lives in its own top-level folder and is self-contained.

- Work inside the project folder you were asked about; don't edit or import across projects unless told to.
- Each project owns its own dependencies, config, tests, and README (e.g. a per-project `requirements.txt` or `pyproject.toml`). Heavy shared dependencies such as torch may live in the shared conda environment `playground`; projects document their required shared versions and list extra dependencies in their own requirements. Don't add project-specific dependencies at the repo root.
- Run commands from inside the project folder, not the repo root.
- When you add a new project, document its run/test commands in its own README, and add a one-line entry to the "Projects" list below.
- The root `main.py` is the unmodified PyCharm sample script, not a real project.

## Projects

- `hyperneat-snake/`: GPU-batched HyperNEAT Snake evolution and board-size transfer experiments.
- `flood-prep/`: Flood-preparation puzzle prototype (pygame + numpy virtual-pipe water sim).
- `kostkov/`: Czech web game (PWA) that teaches children 6–9 arithmetic with blocks (Vite, TypeScript, Preact).

## Environment

- Developed on Windows with PyCharm (interpreter configured in `.idea/`).
- Default git branch is `master`; PRs target `main`.
