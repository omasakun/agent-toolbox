import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { saveAssets } from "./chatgpt-share-assets.ts";
import { parseSharePayload, renderMarkdown, renderHtml } from "./chatgpt-share-parser.ts";

test("saves known attachments and links them to their message", async () => {
  const directory = await mkdtemp(join(tmpdir(), "share-assets-test-"));
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response("file contents", { headers: { "content-type": "text/plain" } });
    const payload = { linear_conversation: [{ id: "m" }], mapping: { m: { message: { author: { role: "user" }, content: { content_type: "text", parts: ["hi"] }, metadata: { attachments: [{ id: "file_123", name: "../test.txt" }] } } } } };
    const assets = await saveAssets(payload, "share", directory);
    assert.equal(assets[0].status, "saved");
    assert.equal(await readFile(join(directory, assets[0].path!), "utf8"), "file contents");
    const conversation = parseSharePayload(payload);
    conversation.messages[0].assets = assets;
    assert.match(renderMarkdown(conversation), /share\.assets\/file_123-/);
    assert.match(renderHtml(conversation), /<a href=/);
    assert.deepEqual(JSON.parse(await readFile(join(directory, "share.assets.json"), "utf8")), JSON.parse(JSON.stringify(assets)));
  } finally { globalThis.fetch = originalFetch; await rm(directory, { recursive: true, force: true }); }
});

test("records inaccessible attachments without fetching arbitrary URLs", async () => {
  const directory = await mkdtemp(join(tmpdir(), "share-assets-test-"));
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response("", { status: 401 });
    const payload = { linear_conversation: [{ id: "m" }], mapping: { m: { message: { author: { role: "user" }, metadata: { attachments: [{ id: "file_456", name: "x" }] } } } } };
    const assets = await saveAssets(payload, "share", directory);
    assert.equal(assets[0].status, "unavailable");
    assert.match(assets[0].error!, /401/);
  } finally { globalThis.fetch = originalFetch; await rm(directory, { recursive: true, force: true }); }
});



test("resolves assistant sandbox files through the shared conversation endpoint", async () => {
  const directory = await mkdtemp(join(tmpdir(), "share-assets-test-"));
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => {
      if (String(url).includes("file_from_message")) {
        assert.match(String(url), /file_path=%2Fmnt%2Fdata%2Farchive-round3.md/);
        return Response.json({ download_url: "https://files.oaiusercontent.com/file" });
      }
      return new Response("sandbox content");
    };
    const payload = { linear_conversation: [{ id: "m" }], mapping: { m: { message: { author: { role: "assistant" }, content: { content_type: "text", parts: ["[file](sandbox:/mnt/data/archive-round3.md) [again](sandbox:/mnt/data/archive-round3.md)"] } } } } };
    const assets = await saveAssets(payload, "share", directory);
    assert.equal(assets.length, 1);
    assert.equal(assets[0].source, "sandbox:/mnt/data/archive-round3.md");
    assert.equal(assets[0].status, "saved");
    assert.equal(await readFile(join(directory, assets[0].path!), "utf8"), "sandbox content");
  } finally { globalThis.fetch = originalFetch; await rm(directory, { recursive: true, force: true }); }
});


test("finds Link component URLs and deduplicates repeated references", async () => {
  const directory = await mkdtemp(join(tmpdir(), "share-assets-test-"));
  const originalFetch = globalThis.fetch;
  const requests: string[] = [];
  try {
    globalThis.fetch = async (url) => {
      requests.push(String(url));
      if (String(url).includes("file_from_message")) return Response.json({ download_url: "https://files.oaiusercontent.com/file" });
      return new Response("contents");
    };
    const payload = { linear_conversation: [{ id: "m" }], mapping: { m: { message: { author: { role: "assistant" }, content: { content_type: "text", parts: [`<Link title="CSV" url="sandbox:/mnt/data/archive-round2.csv"/> [again](sandbox:/mnt/data/archive-round2.csv) <Link url='sandbox:/mnt/data/archive-round2.json' title='JSON'/>`] } } } } };
    const assets = await saveAssets(payload, "share", directory);
    assert.deepEqual(assets.map(a => a.name).sort(), ["archive-round2.csv", "archive-round2.json"]);
    assert.ok(assets.every(a => a.status === "saved"));
    assert.equal(requests.length, 4);
    assert.ok(requests.some(url => url.includes("file_path=%2Fmnt%2Fdata%2Farchive-round2.csv")));
  } finally { globalThis.fetch = originalFetch; await rm(directory, { recursive: true, force: true }); }
});
