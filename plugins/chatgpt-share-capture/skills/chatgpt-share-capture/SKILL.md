---
name: chatgpt-share-capture
description: Save a public ChatGPT shared conversation as JSON, Markdown, and HTML when the user asks to export or archive it.
---

# Save a shared ChatGPT conversation

Use the provided capture script when the current environment can run Node.js and write files:

```sh
node <skill-directory>/scripts/capture-chatgpt-share.ts <share-url> <output-directory>
```

The script requires Node.js 24.12 or newer and uses built-in type stripping, `fetch`, and argument parsing. If the required Node.js version or local file access is unavailable, explain the limitation and use only capabilities available in the current host. Do not claim an export was saved unless the output files were actually created.

The script first writes the unfiltered API response as `<share-id>.json`, then writes `<share-id>.md` and `<share-id>.html`, overwriting files with matching names. The JSON may contain hidden context, reasoning, tool-directed messages, and metadata. The script attempts to download recognized conversation attachments without authentication, saves them in `<share-id>.assets/`, and records success or failure in `<share-id>.assets.json`. Files requiring authentication or using unsupported formats may be unavailable. Assistant-generated sandbox links are resolved using the shared conversation file endpoint when available. Rendered files link to saved attachments and report unavailable ones. Downloads are limited to 50 MiB each. Hidden context, reasoning, and tool-directed messages are excluded from the rendered files. If parsing fails, JSON remains available and any existing Markdown and HTML files are not updated.

Before saving, verify that the URL is a public ChatGPT share URL and use the output directory requested by the user. If no output directory was specified, choose a suitable directory in the current writable workspace and report its path. Shared content may contain sensitive information, so do not publish or commit the output unless the user asks.

If retrieval fails or the payload contains an unsupported message format, report the failure without presenting a partial result as complete. Text is preserved as supplied, including citation markers. Completeness cannot be verified beyond the messages present in the API response.
