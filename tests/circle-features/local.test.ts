import { expect, test } from "bun:test";
import { act, makeGroup, net } from "./harness";

const local = async (p: any) => (await act(p, "local", undefined, "GET")).d;

test("story, top 5 songs and top 5 movies for each member, in the reader's language", async () => {
  const [a, b] = await makeGroup(["Ana", "Ben"], "friends", ["en", "es"], ["Oakland, CA, US", "Lisbon, Portugal"]);
  let d: any; for (let i = 0; i < 10; i++) { d = await local(b); if (!d.pending) break; await Bun.sleep(300); }
  expect(d.pending).toBe(false); expect(d.lang).toBe("es"); expect(d.members.map((m: any) => m.id)).toEqual([a.mid, b.mid]);
  for (const m of d.members) {
    expect(m.story.headline).toStartWith("[es] Duck elected"); expect(m.story.original).toStartWith("Duck elected"); expect(m.story.url).toStartWith("https://");
    expect(m.music.length).toBe(5); expect(m.movies.length).toBe(5); expect(m.music[0].previewUrl).toStartWith("https://nearune.test/api/music-preview?");
  }
  expect(d.members[0].story.original).toContain("Oakland"); expect(d.members[1].story.original).toContain("Lisbon");
});

test("a slow story doesn't hold up the page: pending, then it's there, looked up once", async () => {
  const [a] = await makeGroup(["Ana"], "friends", [], ["Fresno, CA, US"]);
  net.storyDelay = 3200;
  try {
    const t = Date.now(), d = await local(a);
    expect(Date.now() - t).toBeLessThan(3100); expect(d.pending).toBe(true); expect(d.members[0].story).toBeNull(); expect(d.members[0].movies.length).toBe(5);
  } finally { net.storyDelay = 0; }
  let d: any; for (let i = 0; i < 12; i++) { d = await local(a); if (!d.pending) break; await Bun.sleep(300); }
  expect(d.members[0].story.headline).toContain("Fresno"); expect(d.members[0].story.original).toBeNull();
}, 20000);

test("only members can open it", async () => {
  const [a] = await makeGroup(["Ana"]); expect((await act({ ...a, key: "x:y" }, "local", undefined, "GET")).status).toBe(403);
});
