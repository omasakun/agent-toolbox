import type { Asset } from "./chatgpt-share-assets.ts";
type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export interface Conversation {
  shareId: string | undefined;
  title: string;
  messages: { role: "user" | "assistant"; content: string; id?: string; assets?: Asset[] }[];
}

function object(value: Json | undefined): { [key: string]: Json } {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function parseConversation(data: Record<string, Json>, shareId: Json | undefined): Conversation {
  if (!Array.isArray(data.linear_conversation)) throw new Error("share payload has no linear conversation");
  const mapping = object(data.mapping);
  const messages: Conversation["messages"] = [];
  for (const entry of data.linear_conversation) {
    const id = object(entry).id;
    if (typeof id === "string" && !Object.hasOwn(mapping, id)) throw new Error(`share payload is missing message ${id}`);
    const node = object(typeof id === "string" ? mapping[id] : entry);
    if (!Object.keys(node).length) throw new Error("share payload contains an invalid conversation entry");
    if (!Object.hasOwn(node, "message") && !Object.hasOwn(node, "author") && Array.isArray(node.children) && !Object.hasOwn(node, "parent")) continue;
    const message = object(node.message ?? node);
    const role = object(message.author).role;
    if (role === "system" || role === "tool") continue;
    if (role !== "user" && role !== "assistant") throw new Error("share payload contains an unrecognized message role");
    const metadata = object(message.metadata);
    if (metadata.is_visually_hidden_from_conversation === true || metadata.is_user_system_message === true) continue;
    if (typeof message.recipient === "string" && message.recipient !== "all") continue;
    const content = messageContent(message.content);
    if (content !== null) messages.push({ role, content, id: typeof id === "string" ? id : undefined });
  }
  if (!messages.length) throw new Error("share payload contains no user or assistant messages");
  const id = typeof shareId === "string" ? shareId : data.conversation_id;
  return {
    shareId: typeof id === "string" ? id : undefined,
    title: typeof data.title === "string" ? data.title : "Shared ChatGPT conversation",
    messages,
  };
}

export function parseSharePayload(payload: unknown): Conversation {
  return parseConversation(object(payload as Json), object(payload as Json).conversation_id);
}

function messageContent(value: Json | undefined): string | null {
  const content = object(value);
  const type = content.content_type;
  if (["model_editable_context", "reasoning_recap", "thoughts", "tool_response"].some((item) => item === type)) return null;
  if (type === "code") {
    if (typeof content.text !== "string") throw new Error("invalid code message");
    const language = typeof content.language === "string" && content.language !== "unknown" ? content.language : "";
    let fenceLength = 3;
    for (const match of content.text.matchAll(/`+/gu)) fenceLength = Math.max(fenceLength, match[0].length + 1);
    const fence = "`".repeat(fenceLength);
    return `${fence}${language}\n${content.text}\n${fence}`;
  }
  if (type !== "text" && type !== "multimodal_text") throw new Error(`unsupported message content type: ${String(type)}`);
  if (!Array.isArray(content.parts)) throw new Error("message has no content parts");
  return content.parts.map((part) => {
    if (typeof part === "string") return part;
    if (type === "text") throw new Error("unsupported text message part");
    const item = object(part);
    const kind = item.content_type ?? item.type;
    if (kind === "file") return "[attachment]";
    if (kind === "image_asset_pointer") return "[image attachment]";
    if (kind === "text") {
      if (typeof item.text === "string") return item.text;
      if (Array.isArray(item.text) && item.text.every((text) => typeof text === "string")) return item.text.join("\n");
    }
    throw new Error(`unsupported multimodal message part: ${String(kind)}`);
  }).join("\n\n");
}

function assetUrl(path: string): string {
  return path.split("/").map((part) => encodeURIComponent(part).replace(/[!'()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)).join("/");
}

export function renderMarkdown(conversation: Conversation): string {
  const lines = [`# ${conversation.title}`, ""];
  for (const message of conversation.messages) {
    lines.push(`### ${message.role === "user" ? "User" : "Assistant"}`, "", message.content, "");
    for (const asset of message.assets ?? []) {
      const label = asset.name.replace(/[\\\[\]]/g, "\\$&").replace(/[\r\n]/g, " ");
      lines.push(asset.path ? `[${label}](${assetUrl(asset.path)})` : `[Attachment unavailable: ${label} (${asset.error})]`, "");
    }
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

export function renderHtml(conversation: Conversation): string {
  const title = escapeHtml(conversation.title);
  // Semantic HTML remains readable offline without scripts or external stylesheets.
  return [
    "<!doctype html>",
    "<html>",
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${title}</title>`,
    "</head>",
    "<body><main>",
    `<h1>${title}</h1>`,
    ...conversation.messages.map(
      ({ role, content, assets }) =>
        `<article class="message ${role}"><h2>${role === "user" ? "User" : "Assistant"}</h2><pre>${escapeHtml(content)}</pre>${(assets ?? []).map((asset) => asset.path ? `<p><a href="${escapeHtml(assetUrl(asset.path))}">${escapeHtml(asset.name)}</a></p>` : `<p>Attachment unavailable: ${escapeHtml(asset.name)} (${escapeHtml(asset.error ?? "unknown error")})</p>`).join("")}</article>`,
    ),
    "</main></body>",
    "</html>",
    "",
  ].join("\n");
}
