import { afterAll, beforeAll, expect, test } from "bun:test";
import { act, makeGroup } from "./harness";
import { handleViciniRoom } from "../../src/vicini-link";
import { saveState } from "../../src/storage";
import { buildPageHtml } from "../../src/page";

// Crowns in a Nearune room: one per Vicini group, and never a surprise.
const room = async (id: string, body: any) => (await handleViciniRoom(id, body, "https://nearune.test")).body;
const makeRoom = (id: string) => saveState(id, (s: any) => {
  s.people = { mark: { name: "Ana", location: "Austin, TX", language: "English", confirmed: true, tz: "America/Chicago" }, nikita: { name: "Partner", location: "Austin, TX", language: "English", confirmed: true, tz: "America/Chicago" } };
});
const M = { who: "mark" }, N = { who: "nikita" };
beforeAll(() => { process.env.VICINI_IN_ROOMS = "on"; }); afterAll(() => { delete process.env.VICINI_IN_ROOMS; });

test("a group started from the room has a crown both can see, and one for the partner once they join", async () => {
  await makeRoom("crownone");
  expect((await room("crownone", M)).crowns).toEqual({ mark: [], nikita: [] });
  await room("crownone", { ...M, action: "start", groupType: "friends", groupName: "Sunday crew" });
  for (const p of [M, N]) expect((await room("crownone", p)).crowns).toEqual({ mark: [{ name: "Sunday crew", count: 1, max: 6 }], nikita: [] });
  await room("crownone", { ...N, action: "join" });
  const two = { name: "Sunday crew", count: 2, max: 6 };
  for (const p of [M, N]) expect((await room("crownone", p)).crowns).toEqual({ mark: [two], nikita: [two] });
});

test("any other group stays private until its person shows it, and goes away when hidden or left", async () => {
  await makeRoom("crowntwo"); const [a] = await makeGroup(["Ana", "Ben", "Cy"]);
  await act(a, "nearune", { code: (await room("crowntwo", { ...M, action: "code" })).code });
  let mine = await room("crowntwo", M), theirs = await room("crowntwo", N);
  expect(mine.groups.length).toBe(1); expect(mine.groups[0].crown).toBe(false); expect(mine.crowns.mark).toEqual([]);
  // The partner's phone isn't sent the name, the id or even that there is one.
  expect(theirs.groups).toEqual([]); expect(theirs.crowns.mark).toEqual([]);
  for (const s of [mine.groups[0].name, mine.groups[0].id]) expect(JSON.stringify(theirs)).not.toContain(s);
  const id = mine.groups[0].id;
  await room("crowntwo", { ...N, action: "crown", id, show: true }); expect((await room("crowntwo", N)).crowns.mark).toEqual([]); // not theirs to show
  await makeRoom("crownother"); await room("crownother", { ...M, action: "crown", id, show: true }); expect((await room("crowntwo", N)).crowns.mark).toEqual([]);
  mine = await room("crowntwo", { ...M, action: "crown", id, show: true }); expect(mine.groups[0].crown).toBe(true);
  theirs = await room("crowntwo", N); expect(theirs.crowns.mark).toEqual([{ name: mine.groups[0].name, count: 3, max: mine.groups[0].max }]);
  for (const s of ["Ben", "Cy", id, a.id]) expect(JSON.stringify(theirs)).not.toContain(s); // never who, or which group
  await saveState("crowntwo", (s: any) => { s.blocked = { nikita: true }; }); expect((await room("crowntwo", N)).crowns.mark).toEqual([]);
  await saveState("crowntwo", (s: any) => { delete s.blocked; });
  await room("crowntwo", { ...M, action: "crown", id, show: false }); expect((await room("crowntwo", N)).crowns.mark).toEqual([]);
  await room("crowntwo", { ...M, action: "crown", id, show: true }); await act(a, "leave");
  expect((await room("crowntwo", N)).crowns.mark).toEqual([]); expect((await room("crowntwo", M)).groups).toEqual([]);
});

test("one crown per group, and several groups give several", async () => {
  await makeRoom("crownfour");
  for (const names of [["Ana", "Bo"], ["Ana", "Di", "Ed"]]) {
    const [a] = await makeGroup(names); await act(a, "nearune", { code: (await room("crownfour", { ...M, action: "code" })).code });
  }
  for (const g of (await room("crownfour", M)).groups) await room("crownfour", { ...M, action: "crown", id: g.id, show: true });
  await room("crownfour", { ...M, action: "start", groupType: "family", groupName: "Family" });
  expect((await room("crownfour", N)).crowns.mark.map((c: any) => c.count).sort()).toEqual([1, 2, 3]);
});

test("off while VICINI_IN_ROOMS is off; the room page still parses", async () => {
  process.env.VICINI_IN_ROOMS = "off"; expect(await room("crownone", M)).toEqual({ on: false }); process.env.VICINI_IN_ROOMS = "on";
  for (const m of buildPageHtml("abc", "1").matchAll(/<script>([\s\S]*?)<\/script>/g)) expect(() => new Function(m[1])).not.toThrow();
});
