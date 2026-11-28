---
name: chatgpt-share-capture
description: Save a public ChatGPT shared conversation as JSON, Markdown, and HTML when the user asks to export or archive it.
---

# Save a shared ChatGPT conversation

Run the bundled script with Node.js 24.12 or newer and write access to the output directory. It uses Node.js built-in type stripping, `fetch`, and argument parsing; no packages are required.

```sh
node <skill-directory>/scripts/capture-chatgpt-share.ts <share-url> <output-directory>
```

Use a public HTTPS ChatGPT share URL and the directory requested by the user. If none was specified, choose a suitable directory in the current writable workspace and report its path. If the runtime or file access is unavailable, explain the limitation and use only capabilities available in the host.

The script overwrites matching output files:

- `<share-id>.json`: the unfiltered API response, which may contain hidden context, reasoning, tool-directed messages, and metadata.
- `<share-id>.md` and `<share-id>.html`: rendered conversation text, excluding hidden context, reasoning, and tool-directed messages. Text, including citation markers, is preserved as supplied.
- `<share-id>.assets/` and `<share-id>.assets.json`: recognized attachments downloaded without authentication and a manifest recording successes and failures. Rendered files link to saved attachments and report unavailable ones. Downloads are limited to 50 MiB each; authenticated or unsupported files may be unavailable. Assistant-generated sandbox links use the shared conversation file endpoint when available.

If parsing fails, the JSON remains available and existing Markdown and HTML files are not updated. Report retrieval or parsing failures and unavailable attachments; do not claim a complete export or saved files without verifying them. Completeness cannot be verified beyond the API response.

Shared content may contain sensitive information. Do not publish or commit the output unless the user asks.
