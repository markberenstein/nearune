// Run by storage.test.ts, with real S3 requests going to its stand-in store.
import { expect, test } from "bun:test";
import { act, call, dataUrl, jpeg, makeGroup, type Phone } from "./harness";
import { readGroup } from "../../src/circle";
import { s3, useS3 } from "../../src/storage";

async function fill(p: Phone): Promise<string[]> {
  const f = new FormData(); f.set("video", new Blob([new Uint8Array(5000)], { type: "video/mp4" })); f.append("frame", new Blob([jpeg()], { type: "image/jpeg" }));
  expect((await call("POST", "/circle/api/g/" + p.id + "/video-upload", f, p)).status).toBe(200);
  await act(p, "puzzle-add", { pictures: [1, 2].map((n) => ({ dataUrl: dataUrl(jpeg(n)), question: "q", answer: "a" + n })) });
  const g = (await readGroup(p.id))!, mine = [g.puzzle!.current!, ...g.puzzle!.queue].filter((x) => x.by === p.mid);
  return ["photo-" + p.mid + ".jpg", "video-" + p.mid, ...mine.map((x) => "puzzle-" + x.id + ".jpg")].map((x) => "circle/" + p.id + "/" + x);
}
const there = (keys: string[]) => Promise.all(keys.map((k) => s3!.file(k).exists()));

test("leave, removed, and the last person out: the files are gone when the request answers", async () => {
  expect(useS3).toBe(true); const [a, b, c] = await makeGroup(["Ana", "Ben", "Cy"]);
  const files = [await fill(a), await fill(b), await fill(c)]; for (const f of files) { expect(f.length).toBe(4); expect(await there(f)).toEqual([true, true, true, true]); }
  await act(b, "leave"); expect(await there(files[1])).toEqual([false, false, false, false]); expect(await there(files[2])).toEqual([true, true, true, true]);
  await act(a, "remove", { mid: c.mid }); expect(await there(files[2])).toEqual([false, false, false, false]);
  await act(a, "answer", { text: "secretword" }); await act(a, "nhie", undefined, "GET"); await act(a, "leave"); expect(await there(files[0])).toEqual([false, false, false, false]);
  const left = JSON.parse(await s3!.file("circle/" + a.id + ".json").text()); expect(left).toEqual({ id: a.id, kind: "group", createdAt: left.createdAt, name: "", members: {}, order: [], answers: {}, deleted: true });
});
