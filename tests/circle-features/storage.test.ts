import { expect, test } from "bun:test";
import { join } from "node:path";

// A tiny S3 on this PC: put, read, check and delete. Nothing leaves the machine.
test("with S3 storage, leaving, removal and deleting a group remove every stored file", async () => {
  const store = new Map<string, Uint8Array>(); let deletes = 0;
  const srv = Bun.serve({ port: 0, hostname: "127.0.0.1", async fetch(r) {
    const k = decodeURIComponent(new URL(r.url).pathname).replace(/^\/b\//, "");
    if (r.method === "PUT") { store.set(k, new Uint8Array(await r.arrayBuffer())); return new Response("", { headers: { etag: '"1"' } }); }
    if (r.method === "DELETE") { deletes++; store.delete(k); return new Response(null, { status: 204 }); }
    const v = store.get(k);
    if (!v) return new Response(r.method === "HEAD" ? null : "<Error><Code>NoSuchKey</Code></Error>", { status: 404 });
    return new Response(r.method === "HEAD" ? null : (v as any), { headers: { "content-length": String(v.length), etag: '"1"' } });
  } });
  try {
    const p = Bun.spawn([process.execPath, "test", "./tests/circle-features/s3-leave.ts"], { cwd: join(import.meta.dir, "../.."), stdout: "pipe", stderr: "pipe",
      env: { ...process.env, S3_ENDPOINT: "http://127.0.0.1:" + srv.port, S3_BUCKET: "b", S3_ACCESS_KEY_ID: "x", S3_SECRET_ACCESS_KEY: "y", S3_REGION: "auto" } });
    const out = await new Response(p.stderr).text(), code = await p.exited;
    expect(code === 0 ? "" : out).toBe(""); expect(deletes).toBeGreaterThanOrEqual(12);
    expect([...store.keys()].filter((k) => !/^circle\/[a-z0-9]{10}\.json$/.test(k) && k.startsWith("circle/"))).toEqual([]);
  } finally { srv.stop(true); }
}, 60000);
