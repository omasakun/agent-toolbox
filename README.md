# Agent Toolbox

Available plugins are listed in [marketplace.json](.agents/plugins/marketplace.json).

- [chatgpt-share-capture](plugins/chatgpt-share-capture/skills/chatgpt-share-capture/SKILL.md) — save a public ChatGPT shared conversation.

## Install with skills

From a project directory, install from a local checkout:

```sh
npx skills add /path/to/agent-toolbox --skill chatgpt-share-capture
```

Alternatively, use the Git repository URL as the source. The skill requires Node.js 24.12 or newer to run its bundled scripts.
