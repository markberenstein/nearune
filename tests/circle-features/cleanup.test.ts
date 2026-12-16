import { expect, test } from "bun:test";
import { act, dataUrl, eleven, jpeg, makeGroup, state } from "./harness";
import { changeGroup } from "../../src/circle"; // first: the feature files load through it
import { eraseFile, keepFile, retryErasures } from "../../src/circle-cleanup";
import { putFile } from "../../src/circle-media";
import { readSideFile } from "../../src/storage";

const list = async () => JSON.parse((await readSideFile("vicini-cleanup.json")) || '{"files":[],"voices":[]}');
test("a voice ElevenLabs didn't delete is tried again until it's gone", async () => {
  const [a, b] = await makeGroup(["Ana", "Ben"]); await act(a, "voice-record", { dataUrl: "data:audio/m4a;base64," + Buffer.alloc(5000).toString("base64"), agreed: true });
  const id = [...eleven.voices.keys()].pop()!; eleven.down = true;
  expect((await act(a, "leave")).status).toBe(200); expect(eleven.voices.has(id)).toBe(true); expect((await list()).voices).toEqual([id]);
  await retryErasures(); expect((await list()).voices).toEqual([id]); eleven.down = false;
  await retryErasures(); expect(eleven.voices.has(id)).toBe(false); expect((await list()).voices).toEqual([]); expect((await state(b)).count).toBe(1);
});
test("a file that didn't delete is tried again, and never takes a newer one with it", async () => {
  const path = (n: string) => "./local-circle-aaaaaaaaaa-" + n, real = Bun.file; const fail = () => { (Bun as any).file = (p: any, o: any) => String(p).includes("photo-x") ? { exists: async () => { throw new Error("storage down"); } } : real(p, o); };
  for (const n of ["photo-x1.jpg", "photo-x2.jpg"]) await putFile("aaaaaaaaaa", n, jpeg(), "image/jpeg");
  fail(); try { await eraseFile("aaaaaaaaaa", "photo-x1.jpg"); await eraseFile("aaaaaaaaaa", "photo-x2.jpg"); } finally { (Bun as any).file = real; }
  expect((await list()).files.length).toBe(2); await putFile("aaaaaaaaaa", "photo-x2.jpg", jpeg(9), "image/jpeg"); await retryErasures();
  expect(await Bun.file(path("photo-x1.jpg")).exists()).toBe(false); expect(await Bun.file(path("photo-x2.jpg")).exists()).toBe(true); expect((await list()).files).toEqual([]); await keepFile("aaaaaaaaaa", "none");
});
test("the 30 free days are sent to the group and the join screen even while the pass is off", async () => {
  const [a] = await makeGroup(["Ana"]); const s = await state(a), days = (Date.parse(s.freeUntil) - Date.now()) / 86400000; expect(s.pass).toBeNull(); expect(days).toBeGreaterThan(29.9); expect(days).toBeLessThanOrEqual(30);
  const prev = async () => (await act(a, "preview?token=" + s.invite.split("/j/")[1], undefined, "GET")).d; expect((await prev()).freeUntil).toBe(s.freeUntil);
  await changeGroup(a.id, (g) => { g.createdAt = new Date(Date.now() - 31 * 86400000).toISOString(); }); expect((await prev()).freeUntil).toBeNull(); expect((await state(a)).freeUntil).toBeNull(); void dataUrl;
});
