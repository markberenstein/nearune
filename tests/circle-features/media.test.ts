import { beforeEach, expect, test } from "bun:test";
import { act, call, dataUrl, jpeg, joinGroup, makeGroup, member, net, state, type Phone } from "./harness";

const photo = (viewer: Phone | undefined, of: Phone, what = "photo", headers = {}) => call("GET", "/circle/api/g/" + of.id + "/" + what + "?who=" + of.mid, undefined, viewer, headers);
beforeEach(() => { net.verdict = "OK"; net.slack = []; });

test("photo: shared, seen by the group only, replaced, captioned, removed", async () => {
  const [a, b] = await makeGroup(["Ana", "Ben"], "friends", ["en", "es"]);
  const up = await act(a, "photo-upload", { dataUrl: dataUrl(jpeg(1)), caption: "x".repeat(300) });
  expect(up.status).toBe(200);
  expect(member(up.d, a)).toMatchObject({ photoKind: "photo", blocked: false }); expect(member(up.d, a).photoCaption.length).toBe(200);
  const r = await photo(b, a);
  expect(r.status).toBe(200); expect(r.headers.get("content-type")).toBe("image/jpeg"); expect(r.headers.get("cache-control")).toContain("private");
  expect(Buffer.from(await r.arrayBuffer()).equals(jpeg(1))).toBe(true);
  expect((await photo(undefined, a)).status).toBe(403);
  const [stranger] = await makeGroup(["Zed"]); expect((await photo({ ...stranger, id: a.id }, a)).status).toBe(403);
  await act(a, "photo-upload", { dataUrl: dataUrl(jpeg(2)) });
  expect(Buffer.from(await (await photo(b, a)).arrayBuffer()).equals(jpeg(2))).toBe(true);
  expect(member(await state(b), a).photoCaption).toBeNull();
  await act(a, "photo-caption", { caption: "my garden" });
  expect(member(await state(b), a)).toMatchObject({ photoCaption: "my garden", photoCaptionTr: "[es] my garden" });
  expect(member(await state(a), a).photoCaptionTr).toBeNull();
  expect((await act(a, "photo-delete")).status).toBe(200);
  expect(member(await state(b), a).photoAt).toBeNull(); expect((await photo(b, a)).status).toBe(404);
});

test("photo: refused when it isn't a JPEG, is too small or big, is blocked, or can't be checked", async () => {
  const [a] = await makeGroup(["Ana"]);
  for (const d of [undefined, "data:image/png;base64,AAAA", dataUrl(jpeg(1, 100)), "data:image/jpeg;base64," + Buffer.alloc(900, 7).toString("base64")]) expect((await act(a, "photo-upload", { dataUrl: d })).status).toBe(400);
  expect((await act(a, "photo-upload", { dataUrl: dataUrl(jpeg(1, 4 * 1024 * 1024 + 1)) })).status).toBe(413);
  net.verdict = "BLOCK IMAGE sexual";
  const no = await act(a, "photo-upload", { dataUrl: dataUrl(jpeg()) });
  expect(no.status).toBe(422); expect(no.d).toMatchObject({ part: "image", why: "sexual" }); expect(net.slack.join()).toContain("blocked a picture");
  net.verdict = "hmm"; expect((await act(a, "photo-upload", { dataUrl: dataUrl(jpeg()) })).status).toBe(503);
  expect(member(await state(a), a).photoAt).toBeNull();
});

test("30 uploads an hour for the whole group", async () => {
  const [a, b] = await makeGroup(["Ana", "Ben"]);
  for (let i = 0; i < 30; i++) expect((await act(i % 2 ? a : b, "photo-upload", { dataUrl: dataUrl(jpeg()) })).status).toBe(200);
  expect((await act(a, "photo-upload", { dataUrl: dataUrl(jpeg()) })).status).toBe(429);
});

test("video: every still is checked, plays in pieces, and a photo replaces it", async () => {
  const [a, b] = await makeGroup(["Ana", "Ben"]);
  const form = (stills: number) => { const f = new FormData(); f.append("video", new Blob([Buffer.alloc(5000, 9)], { type: "video/mp4" }), "v.mp4"); for (let i = 0; i < stills; i++) f.append("frame", new Blob([jpeg(i + 1)], { type: "image/jpeg" }), "f.jpg"); f.append("caption", "the beach"); return f; };
  const send = (f: FormData) => call("POST", "/circle/api/g/" + a.id + "/video-upload", f, a);
  expect((await send(form(0))).status).toBe(400);
  const before = net.checks; expect((await send(form(3))).status).toBe(200); expect(net.checks - before).toBe(3);
  expect(member(await state(b), a)).toMatchObject({ photoKind: "video", photoCaption: "the beach" });
  const part = await photo(b, a, "video", { range: "bytes=10-19" });
  expect(part.status).toBe(206); expect(part.headers.get("content-range")).toBe("bytes 10-19/5000"); expect((await part.arrayBuffer()).byteLength).toBe(10);
  expect((await photo(b, a, "video", { range: "bytes=9000-" })).status).toBe(416);
  expect((await (await photo(b, a, "video")).arrayBuffer()).byteLength).toBe(5000);
  expect((await photo(undefined, a, "video")).status).toBe(403);
  await act(a, "photo-upload", { dataUrl: dataUrl(jpeg()) }); expect((await photo(b, a, "video")).status).toBe(404);
});

test("link: web addresses only, with a note, removable", async () => {
  const [a, b] = await makeGroup(["Ana", "Ben"]);
  for (const url of ["", "javascript:alert(1)", "file:///etc/passwd", "nodots", "https://x.com/" + "a".repeat(700)]) expect((await act(a, "link-share", { url })).status).toBe(400);
  expect((await act(a, "link-share", { url: "example.com/song", note: "listen" })).status).toBe(200);
  expect(member(await state(b), a).link).toMatchObject({ url: "https://example.com/song", note: "listen" });
  await act(a, "link-delete"); expect(member(await state(b), a).link).toBeNull();
});

test("block hides everything from that person, for that viewer only, and can be undone", async () => {
  const [a, b, c] = await makeGroup(["Ana", "Ben", "Cy"]);
  for (const p of [a, b, c]) await act(p, "answer", { text: "answer from " + p.mid });
  await act(a, "photo-upload", { dataUrl: dataUrl(jpeg()), caption: "hi" }); await act(a, "link-share", { url: "example.com" });
  const s = (await act(b, "block", { who: a.mid, blocked: true })).d;
  expect(member(s, a)).toMatchObject({ blocked: true, photoAt: null, photoCaption: null, photoCaptionTr: null, link: null });
  expect(s.answers.map((x: any) => x.mid).sort()).toEqual([b.mid, c.mid].sort()); expect(JSON.stringify(s)).not.toContain("answer from " + a.mid);
  expect((await photo(b, a)).status).toBe(404); expect((await photo(c, a)).status).toBe(200);
  expect((await state(c)).answers.length).toBe(3);
  expect(JSON.stringify(await state(a))).not.toContain('"blocked":true');
  expect((await act(b, "block", { who: b.mid, blocked: true })).status).toBe(400); expect((await act(b, "block", { who: "constructor", blocked: true })).status).toBe(400);
  expect((await act(b, "block", { who: a.mid, blocked: false })).d.answers.length).toBe(3); expect((await photo(b, a)).status).toBe(200);
});

test("report: kept, sent to Slack without formatting tricks, never sent to phones", async () => {
  const [a, b] = await makeGroup(["<!channel> Ana", "Ben"]);
  expect((await act(b, "report", { who: a.mid, kind: "photo", reason: "abuse", note: "<https://x|click>" })).status).toBe(200);
  expect(net.slack.length).toBe(1); expect(net.slack[0]).toContain("photo in group Test crew"); expect(net.slack[0]).not.toContain("<");
  expect((await act(b, "report", { who: "nobody" })).status).toBe(400); expect((await act(b, "report", { who: b.mid })).status).toBe(400);
  for (const p of [a, b]) { const t = JSON.stringify(await state(p)); expect(t).not.toContain("reports"); expect(t).not.toContain("keyHash"); expect(t).not.toContain("click"); }
});

test("leaving or being removed deletes the photo and video files", async () => {
  const [a, b, c] = await makeGroup(["Ana", "Ben", "Cy"]);
  const left = (p: Phone) => Array.from(new Bun.Glob("local-circle-" + p.id + "-*" + p.mid + "*").scanSync({ cwd: "." }));
  for (const p of [b, c]) { await act(p, "photo-upload", { dataUrl: dataUrl(jpeg()) }); expect(left(p).length).toBe(1); }
  await act(a, "block", { who: b.mid, blocked: true });
  await act(b, "leave"); await act(a, "remove", { mid: c.mid });
  expect(left(b)).toEqual([]); expect(left(c)).toEqual([]);
  const token = (await state(a)).invite.split("/j/")[1], d = await joinGroup(a.id, token, "Dee");
  expect(member(await state(a), d).blocked).toBe(false);
});

test("a paused group can still look, delete, report and block, but not share", async () => {
  const [a, b] = await makeGroup(["Ana", "Ben"]);
  await act(a, "photo-upload", { dataUrl: dataUrl(jpeg()) });
  process.env.VICINI_DUE_GROUPS = a.id;
  try {
    expect((await state(b)).pass.paused).toBe(true);
    expect((await act(a, "photo-upload", { dataUrl: dataUrl(jpeg()) })).status).toBe(402); expect((await act(a, "link-share", { url: "example.com" })).status).toBe(402);
    expect((await photo(b, a)).status).toBe(200); expect((await act(b, "report", { who: a.mid })).status).toBe(200); expect((await act(b, "block", { who: a.mid, blocked: true })).status).toBe(200); expect((await act(a, "photo-delete")).status).toBe(200);
  } finally { delete process.env.VICINI_DUE_GROUPS; }
});

test("unknown actions, wrong methods and the web page", async () => {
  const [a] = await makeGroup(["Ana"]);
  expect((await act(a, "nope")).status).toBe(404); expect((await act(a, "photo-upload", undefined, "GET")).status).toBe(405); expect((await act(a, "photo")).status).toBe(405);
  const page = await call("GET", "/c/" + a.id); expect(page.status).toBe(200); expect(await page.text()).toContain("Vicini");
  process.env.GROUP_ROOMS = "off"; try { expect((await photo(a, a)).status).toBe(404); } finally { process.env.GROUP_ROOMS = "on"; }
});

test("the app's streamed video: one file, stills as text", async () => {
  const { act, call, dataUrl, jpeg, makeGroup } = await import("./harness"); const [a] = await makeGroup(["Ana"]);
  const send = (stills: string[]) => { const f = new FormData(); f.set("video", new Blob([new Uint8Array(5000)], { type: "video/quicktime" }), "v.mov"); stills.forEach((s, i) => f.set("still" + i, s)); f.set("caption", "Hi"); return call("POST", "/circle/api/g/" + a.id + "/video-upload", f, a); };
  expect((await send([])).status).toBe(400); expect((await send(["nope"])).status).toBe(400);
  expect((await send([dataUrl(jpeg(1)), dataUrl(jpeg(2))])).status).toBe(200);
  const m = (await act(a, "state", undefined, "GET")).d.members[0]; expect(m.photoKind).toBe("video"); expect(m.photoCaption).toBe("Hi");
});
