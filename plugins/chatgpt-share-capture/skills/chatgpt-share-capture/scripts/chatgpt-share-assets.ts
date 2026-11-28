import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";

const maxBytes = 50 * 1024 * 1024;
type RecordValue = Record<string, any>;
export interface Asset { id: string; source?: string; name: string; messageId: string; mimeType?: string; status: "saved" | "unavailable"; path?: string; error?: string }

// Only follow download links returned by ChatGPT's file service, and never send credentials.
function permitted(url: URL): boolean {
  return url.protocol === "https:" && !url.username && !url.password && !url.port &&
    (url.hostname === "chatgpt.com" || [".oaiusercontent.com", ".blob.core.windows.net", ".amazonaws.com"].some((domain) => url.hostname.endsWith(domain)));
}
async function download(url: string): Promise<Response> {
  for (let redirects = 0; redirects <= 4; redirects++) {
    const parsed = new URL(url);
    if (!permitted(parsed)) throw new Error("download URL is not permitted");
    const response = await fetch(parsed, { redirect: "manual", signal: AbortSignal.timeout(30000) });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new Error("redirect has no location");
      url = new URL(location, parsed).href;
      continue;
    }
    return response;
  }
  throw new Error("too many redirects");
}
export async function saveAssets(payload: any, shareId: string, output: string): Promise<Asset[]> {
  const assets: Asset[] = [];
  const mapping: RecordValue = payload?.mapping ?? {};
  for (const entry of payload?.linear_conversation ?? []) {
    const node = mapping[entry?.id] ?? entry;
    const message = node?.message ?? node;
    if (!["user", "assistant"].includes(message?.author?.role) || message?.metadata?.is_visually_hidden_from_conversation || message?.metadata?.is_user_system_message || (message?.recipient && message.recipient !== "all")) continue;
    const attachments = Array.isArray(message?.metadata?.attachments) ? message.metadata.attachments : [];
    const parts = Array.isArray(message?.content?.parts) ? message.content.parts : [];
    const candidates = [...attachments];
    if (message.author.role === "assistant") {
      for (const part of parts) {
        if (typeof part !== "string") continue;
        const references = [
          ...part.matchAll(/\]\((sandbox:\/mnt\/data\/[^\s)]+)\)/g),
          ...part.matchAll(/<Link\b[^>]*?\burl\s*=\s*(["'])(sandbox:\/mnt\/data\/[^"']+)\1[^>]*>/g),
        ];
        for (const match of references) {
          const source = match[2] ?? match[1];
          if (!candidates.some((item) => item.source === source)) {
            candidates.push({ id: source, source, name: source.slice(source.lastIndexOf("/") + 1) });
          }
        }
      }
    }
    for (const part of parts) {
      if (part?.content_type !== "image_asset_pointer" || typeof part.asset_pointer !== "string") continue;
      const id = /^sediment:\/\/(file_[\w-]+)(?:\?.*)?$/.exec(part.asset_pointer)?.[1];
      if (id && !candidates.some((item) => item?.id === id)) candidates.push({ id, name: id, mime_type: "image/*" });
    }
    for (const item of candidates) {
      const id = item?.id;
      if (typeof id !== "string" || (!/^file_[\w-]+$/.test(id) && !(typeof item.source === "string" && /^sandbox:\/mnt\/data\/[^\r\n]+$/.test(item.source)))) continue;
      if (typeof entry.id !== "string" || !/^[\w-]+$/.test(entry.id)) continue;
      if (assets.some((asset) => asset.id === id && asset.messageId === entry.id)) continue;
      const name = typeof item.name === "string" ? item.name : id;
      const asset: Asset = { id, name, messageId: entry.id, mimeType: item.mime_type, status: "unavailable", ...(item.source ? { source: item.source } : {}) };
      assets.push(asset);
      try {
        if (typeof item.size === "number" && item.size > maxBytes) throw new Error("file exceeds 50 MiB limit");
        const api = item.source
          ? `https://chatgpt.com/backend-anon/share/${encodeURIComponent(shareId)}/file_from_message/${encodeURIComponent(entry.id)}?file_path=${encodeURIComponent(item.source.slice("sandbox:".length))}`
          : `https://chatgpt.com/backend-api/files/${encodeURIComponent(id)}/download?shared_conversation_id=${encodeURIComponent(shareId)}`;
        let response = await download(api);
        if (!response.ok) throw new Error(`file service returned HTTP ${response.status}`);
        if (response.headers.get("content-type")?.includes("application/json")) {
          const data = await response.json() as RecordValue;
          if (typeof data.download_url !== "string") throw new Error("file service did not return a download URL");
          response = await download(data.download_url);
          if (!response.ok) throw new Error(`download returned HTTP ${response.status}`);
        }
        if (Number(response.headers.get("content-length")) > maxBytes) throw new Error("file exceeds 50 MiB limit");
        const chunks: Uint8Array[] = []; let size = 0;
        if (!response.body) throw new Error("empty download response");
        for await (const chunk of response.body) { size += chunk.length; if (size > maxBytes) { await response.body.cancel().catch(() => {}); throw new Error("file exceeds 50 MiB limit"); } chunks.push(chunk); }
        const safeName = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").replace(/[. ]+$/g, "").slice(0, 120) || "attachment";
        const filename = `${item.source ? createHash("sha256").update(`${entry.id}:${id}`).digest("hex").slice(0, 16) : id}-${safeName}`;
        await mkdir(join(output, `${shareId}.assets`), { recursive: true });
        await writeFile(join(output, `${shareId}.assets`, filename), Buffer.concat(chunks));
        asset.path = `${shareId}.assets/${filename}`; asset.status = "saved";
      } catch (error) { asset.error = error instanceof Error ? error.message : String(error); }
    }
  }
  await writeFile(join(output, `${shareId}.assets.json`), `${JSON.stringify(assets, null, 2)}\n`, "utf8");
  return assets;
}
