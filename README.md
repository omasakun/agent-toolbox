# Agent Toolbox

Plugins are registered in [marketplace.json](.agents/plugins/marketplace.json).

- [chatgpt-share-capture](plugins/chatgpt-share-capture/skills/chatgpt-share-capture/SKILL.md) — save a public ChatGPT shared conversation.

## Install a skill

From a project directory, run:

```sh
npx skills add /path/to/agent-toolbox --skill chatgpt-share-capture
```

A Git repository URL can also be used as the source. See the skill definition for runtime requirements and usage.
