import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { parseSharePayload, renderHtml, renderMarkdown } from "./chatgpt-share-parser.ts";

const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  options: { help: { type: "boolean", short: "h" } },
  allowPositionals: true,
});

if (values.help) {
  console.log("Usage: node capture-chatgpt-share.ts <share-url> <output-directory>");
} else {
  const [url, outputDirectory, ...extra] = positionals;
  if (!url || !outputDirectory || extra.length) {
    throw new Error("Usage: node capture-chatgpt-share.ts <share-url> <output-directory>");
  }

  const shareUrl = new URL(url);
  if (
    shareUrl.protocol !== "https:" ||
    !["chatgpt.com", "chat.openai.com"].includes(shareUrl.hostname) ||
    shareUrl.username ||
    shareUrl.password ||
    shareUrl.port
  ) {
    throw new Error("share URL must be an HTTPS ChatGPT share URL");
  }
  const match = /^\/share\/([\w-]+)\/?$/u.exec(shareUrl.pathname);
  const shareId = match?.[1];
  if (!shareId) throw new Error("share URL must contain a valid share ID");

  const output = resolve(outputDirectory);
  await mkdir(output, { recursive: true });
  const response = await fetch(`https://chatgpt.com/backend-api/share/${shareId}`);
  if (!response.ok) throw new Error(`ChatGPT share API returned HTTP ${response.status}`);
  const payload = await response.json();
  const jsonPath = join(output, `${shareId}.json`);
  await writeFile(jsonPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  console.log(`saved API response: ${jsonPath}`);
  let conversation;
  try {
    conversation = parseSharePayload(payload);
  } catch (error) {
    throw new Error(`Could not render conversation; JSON was saved at ${jsonPath}. Existing Markdown or HTML files were not updated.`, { cause: error });
  }
  const markdownPath = join(output, `${shareId}.md`);
  const transcript = renderMarkdown(conversation);
  await writeFile(markdownPath, transcript, "utf8");
  await writeFile(join(output, `${shareId}.html`), renderHtml(conversation), "utf8");
  console.log(
    `saved complete transcript: ${markdownPath} (${conversation.messages.length} messages, ${transcript.length} characters)`,
  );
}
