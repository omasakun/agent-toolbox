import test from "node:test";
import assert from "node:assert/strict";
import { parseSharePayload, renderMarkdown, renderHtml } from "./chatgpt-share-parser.ts";

const payload = (content: unknown) => ({ title: "Example", linear_conversation: [{ id: "one" }], mapping: { one: { message: { author: { role: "user" }, content } } } });

test("preserves literal text and citation markers", () => {
  const text = '  {"response":"literal"} turn123 and citation\n';
  const conversation = parseSharePayload(payload({ content_type: "text", parts: [text] }));
  assert.equal(conversation.messages[0].content, text);
  assert.ok(renderMarkdown(conversation).includes(text));
  assert.ok(renderHtml(conversation).includes(text.replaceAll('"', '&quot;')));
});

test("rejects missing entries and unknown content instead of producing partial output", () => {
  assert.throws(() => parseSharePayload({ linear_conversation: [{ id: "missing" }], mapping: {} }), /missing message/);
  assert.throws(() => parseSharePayload(payload({ content_type: "new_format", parts: ["text"] })), /unsupported/);
  assert.throws(() => parseSharePayload(payload({ content_type: "multimodal_text", parts: ["text", { type: "unknown" }] })), /unsupported/);
});

test("represents known attachments and escapes HTML", () => {
  const conversation = parseSharePayload(payload({ content_type: "multimodal_text", parts: ["<hello>", { type: "image_asset_pointer" }, { type: "file" }] }));
  assert.equal(conversation.messages[0].content, "<hello>\n\n[image attachment]\n\n[attachment]");
  assert.match(renderHtml(conversation), /&lt;hello&gt;/);
});


test("skips a message-free root node", () => {
  const data = payload({ content_type: "text", parts: ["hello"] });
  data.linear_conversation.unshift({ id: "root" });
  Object.assign(data.mapping, { root: { children: ["one"] } });
  assert.equal(parseSharePayload(data).messages.length, 1);
});


test("escapes attachment paths in Markdown and HTML", () => {
  const conversation = parseSharePayload(payload({ content_type: "text", parts: ["hello"] }));
  conversation.messages[0].assets = [{ id: "file_1", name: "notes (1).txt", messageId: "one", status: "saved", path: "share.assets/notes (1).txt" }];
  assert.match(renderMarkdown(conversation), /share\.assets\/notes%20%281%29\.txt/);
  assert.match(renderHtml(conversation), /share\.assets\/notes%20%281%29\.txt/);
});

test("renders code containing many backtick runs", () => {
  const conversation = parseSharePayload(payload({ content_type: "code", text: "` ".repeat(150000) }));
  assert.ok(conversation.messages[0].content.startsWith("```\n"));
});
