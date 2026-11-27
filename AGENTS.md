# Agent Toolbox Guidelines

- Keep plugins self-contained so they can be used outside this repository.
- Put each plugin under `plugins/<plugin-name>/` and register it in `.agents/plugins/marketplace.json`.
- Keep skill instructions in `SKILL.md` and bundle scripts and other resources with their plugin.
- Prefer standard runtime capabilities and document any required runtime or dependencies in the skill.
- Do not commit captured conversations or other user data unless explicitly requested.
- Use English throughout.
- Use subject-only Conventional Commits and keep history linear without merge commits.
- Use the repository root's `.temp/` for temporary work and `.worktrees/` for worktrees. These directories' contents are gitignored.