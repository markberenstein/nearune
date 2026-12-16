import { afterAll, beforeAll, expect, test } from "bun:test";
import { act, call, jpeg, makeGroup, state, type Phone } from "./harness";
import { handleViciniRoom } from "../../src/vicini-link";
import { localPhotoPath, readSideFile, saveState } from "../../src/storage";
import { buildPageHtml } from "../../src/page";
import { forClient } from "../../src/util";

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());
const room = async (id: string, body: any) => (await handleViciniRoom(id, body, "https://nearune.test")).body;
const makeRoom = (id: string) => saveState(id, (s: any) => {
  s.people = {
    mark: { name: "Ana", location: "San Mateo, CA, US", language: "English", confirmed: true, tz: "America/Los_Angeles", travelLocation: "Lisbon, Portugal", travelTz: "Europe/Lisbon", photoAt: "2026-12-15T10:00:00Z", photoCaption: "for Partnername" },
    nikita: { name: "Partnername", location: "Secretville, TX, US", language: "English", confirmed: true, tz: "America/Chicago", photoAt: "2026-12-15T11:00:00Z" },
  };
  s.themeSongs = { mark: { day: today, title: "My Song", artist: "Me", reason: "Because Partnername is near", artworkUrl: "https://a.test/1.jpg", history: [] }, nikita: { day: today, title: "Private Song", artist: "Them", reason: "", history: [] } };
});
const card = (s: any, p: Phone) => s.members.find((m: any) => m.id === p.mid).nearune;
beforeAll(() => { process.env.VICINI_IN_ROOMS = "on"; }); afterAll(() => { delete process.env.VICINI_IN_ROOMS; });

test("connect with a code: own song and travel city only, photo only when turned on, nothing about the partner", async () => {
  await makeRoom("roomone"); await Bun.write(localPhotoPath("roomone", "mark"), jpeg(7));
  const [a, b] = await makeGroup(["Ana", "Ben"]); expect((await state(a)).connect).toEqual({ available: true, connected: false, photo: false });
  const code = (await room("roomone", { who: "mark", action: "code" })).code; expect(code).toMatch(/^[A-Z2-9]{6}$/); expect((await room("roomone", { who: "mark", action: "code" })).code).toBe(code);
  const s = (await act(a, "nearune", { code: " " + code.slice(0, 3).toLowerCase() + "-" + code.slice(3) })).d; expect(s.connect).toEqual({ available: true, connected: true, photo: false });
  const seen = await state(b); expect(card(seen, a)).toEqual({ song: { title: "My Song", artist: "Me", artworkUrl: "https://a.test/1.jpg", previewUrl: null, appleMusicUrl: null, spotifyUrl: null }, travel: { location: "Lisbon, Portugal", tz: "Europe/Lisbon" }, photoAt: null });
  for (const secret of ["Partnername", "Secretville", "Private Song", "roomone"]) expect(JSON.stringify(seen)).not.toContain(secret);
  const photo = () => call("GET", "/circle/api/g/" + a.id + "/nearune-photo?who=" + a.mid, undefined, b); expect((await photo()).status).toBe(404);
  await act(a, "nearune", { photo: true }); expect((await photo()).status).toBe(200); expect(card(await state(b), a).photoAt).toBe("2026-12-15T10:00:00Z");
  await act(b, "block", { who: a.mid, blocked: true }); expect(card(await state(b), a)).toBeNull(); expect((await photo()).status).toBe(404);
});

test("codes work once; wrong ones don't; either side can disconnect; leaving disconnects", async () => {
  await makeRoom("roomtwo"); const [a, b] = await makeGroup(["Ana", "Ben"]);
  const code = (await room("roomtwo", { who: "mark", action: "code" })).code;
  for (const bad of ["", "AAAAAA", "constructor", undefined]) expect((await act(a, "nearune", { code: bad })).status).toBe(400);
  await act(a, "nearune", { code }); expect((await act(b, "nearune", { code })).status).toBe(400); expect((await room("roomtwo", { who: "mark" })).connected).toBe(1); expect((await room("roomtwo", { who: "nikita" })).connected).toBe(0);
  expect((await room("roomtwo", { who: "mark", action: "disconnect" })).connected).toBe(0); expect((await state(a)).connect.connected).toBe(false); expect(card(await state(b), a)).toBeNull();
  const again = async () => act(a, "nearune", { code: (await room("roomtwo", { who: "mark", action: "code" })).code });
  await again(); await again(); expect((await room("roomtwo", { who: "mark" })).connected).toBe(1); // reconnecting replaces
  expect((await act(a, "nearune", { off: true })).d.connect.connected).toBe(false); expect((await room("roomtwo", { who: "mark" })).connected).toBe(0);
  await again(); await act(a, "leave"); expect((await room("roomtwo", { who: "mark" })).connected).toBe(0); expect(await readSideFile("vicini-connect.json")).not.toContain("roomtwo");
});

test("hidden until VICINI_IN_ROOMS is on; the room's own record never changes", async () => {
  await makeRoom("roomthree"); const [a] = await makeGroup(["Ana", "Ben"]); let before = ""; await saveState("roomthree", (s) => { before = JSON.stringify(forClient(s)); });
  const code = (await room("roomthree", { who: "mark", action: "code" })).code; await act(a, "nearune", { code });
  await saveState("roomthree", (s) => { expect(JSON.stringify(forClient(s))).toBe(before); });
  for (const v of ["off", "", "someotherroom"]) { process.env.VICINI_IN_ROOMS = v; expect(await room("roomthree", { who: "mark", action: "code" })).toEqual({ on: false }); expect(card(await state(a), a)).toBeNull(); }
  delete process.env.VICINI_IN_ROOMS; expect((await state(a)).connect.available).toBe(false); expect((await act(a, "nearune", { code: "ABCDEF" })).status).toBe(404);
  process.env.VICINI_IN_ROOMS = "on"; expect((await state(a)).connect.connected).toBe(true);
});

test("the Nearune room page still parses", () => {
  const scripts = [...buildPageHtml("abc", "1").matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]); expect(scripts.join("")).toContain("viciniCodeCard");
  for (const s of scripts) expect(() => new Function(s)).not.toThrow();
});
