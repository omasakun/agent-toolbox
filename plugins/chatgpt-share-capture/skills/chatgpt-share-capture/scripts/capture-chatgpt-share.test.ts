import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

test("saves unfiltered JSON before reporting a rendering failure", async () => {
  const directory = await mkdtemp(join(tmpdir(), "share-capture-test-"));
  try {
    const preload = join(directory, "preload.mjs");
    const payload = { title: "Test", linear_conversation: [{ id: "one" }], mapping: { one: { message: { author: { role: "user" }, content: { content_type: "unknown" } } } }, private_data: "retained" };
    await writeFile(preload, `globalThis.fetch = async () => new Response(${JSON.stringify(JSON.stringify(payload))}, {status: 200});`);
    const result = spawnSync(process.execPath, ["--import", pathToFileURL(preload).href, fileURLToPath(new URL("./capture-chatgpt-share.ts", import.meta.url)), "https://chatgpt.com/share/example", directory], { encoding: "utf8" });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /JSON was saved/);
    assert.deepEqual(JSON.parse(await readFile(join(directory, "example.json"), "utf8")), payload);
    await assert.rejects(readFile(join(directory, "example.md")), { code: "ENOENT" });
    await assert.rejects(readFile(join(directory, "example.html")), { code: "ENOENT" });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

