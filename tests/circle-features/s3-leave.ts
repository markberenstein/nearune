// Run by storage.test.ts, with real S3 requests going to its stand-in store.
import { expect, test } from "bun:test";
import { act, call, dataUrl, jpeg, makeGroup, type Phone } from "./harness";
import { changeGroup, readGroup } from "../../src/circle";
import { s3, useS3 } from "../../src/storage";

async function fill(p: Phone, loads = false): Promise<string[]> {
  const f = new FormData(); f.set("video", new Blob([new Uint8Array(5000)], { type: "video/mp4" })); f.append("frame", new Blob([jpeg()], { type: "image/jpeg" }));
  expect((await call("POST", "/circle/api/g/" + p.id + "/video-upload", f, p)).status).toBe(200);
  if (loads) {
    await changeGroup(p.id, (g) => { g.puzzle = { solved: 0, loader: { mid: p.mid, at: new Date().toISOString() } }; });
    expect((await act(p, "puzzle-add", { picture: { dataUrl: dataUrl(jpeg(1)), question: "q", answer: "a" } })).status).toBe(200);
  }
  const mine = [(await readGroup(p.id))!.puzzle?.current].filter((x) => x?.by === p.mid);
  return ["photo-" + p.mid + ".jpg", "video-" + p.mid, ...mine.map((x) => "puzzle-" + x!.id + ".jpg")].map((x) => "circle/" + p.id + "/" + x);
}
const there = (keys: string[]) => Promise.all(keys.map((k) => s3!.file(k).exists()));

test("leave, removed, and the last person out: the files are gone when the request answers", async () => {
  expect(useS3).toBe(true); const [a, b, c] = await makeGroup(["Ana", "Ben", "Cy"]);
  const all = (f: string[], on: boolean) => f.map(() => on); // one puzzle picture at a time: Ben's, then Cy's, then Ana's
  const files = [await fill(a), await fill(b, true)]; for (const f of files) expect(await there(f)).toEqual(all(f, true)); expect(files[1].length).toBe(3);
  await act(b, "leave"); expect(await there(files[1])).toEqual(all(files[1], false)); files.push(await fill(c, true)); expect(files[2].length).toBe(3); expect(await there(files[2])).toEqual(all(files[2], true));
  await act(a, "remove", { mid: c.mid }); expect(await there(files[2])).toEqual(all(files[2], false));
  await act(a, "answer", { text: "secretword" }); await act(a, "nhie", undefined, "GET"); await act(a, "leave"); expect(await there(files[0])).toEqual(all(files[0], false));
  const left = JSON.parse(await s3!.file("circle/" + a.id + ".json").text()); expect(left).toEqual({ id: a.id, kind: "group", createdAt: left.createdAt, name: "", members: {}, order: [], answers: {}, deleted: true });
});
