import { beforeEach, expect, test } from "bun:test";
import { act, gone, joinGroup, makeGroup, net, pushes, state, type Phone } from "./harness";
import { hourIn, viciniSweep } from "../../src/circle-notify";
import { changeGroup, dayOf, readGroup } from "../../src/circle";
import { sendPush } from "../../src/push";
import { groupsHtml } from "../../src/admin-page";

const LA = "America/Los_Angeles";
let nextToken = 1;
const hex = () => (nextToken++).toString(16).padStart(64, "0");
async function phoneOn(p: Phone, kind = "apns"): Promise<string> { const token = kind === "apns" ? hex() : "fcm-registration-token-number-" + nextToken++; expect((await act(p, "push", { kind, token })).status).toBe(200); return token; }
const settle = () => Bun.sleep(60);
const shown = () => pushes.filter((x) => x.title);
/** A moment today (the group's day) when it's this hour in Los Angeles. */
function todayAt(hour: number): number {
  const day = (t: number) => new Intl.DateTimeFormat("en-CA", { timeZone: LA }).format(t), now = Date.now();
  for (let t = now - 86400000; t < now + 86400000; t += 600000) if (day(t) === day(now) && hourIn(LA, t) === hour) return t;
  throw new Error("no such hour");
}
const backdate = (id: string, days: number) => changeGroup(id, (g) => { for (const m of Object.values(g.members)) if (m.nudge) m.nudge.day = "day-" + days; });
beforeEach(async () => { await settle(); pushes.length = 0; gone.clear(); net.asked = ""; net.news = []; });

test("6 PM nudge: once a day, only to those who haven't answered, each in their own language, names never translated", async () => {
  const [a, b, c] = await makeGroup(["Ana", "Ben", "Cy"], "friends", ["en", "en", "es"]);
  const ta = await phoneOn(a), tb = await phoneOn(b), tc = await phoneOn(c, "fcm");
  await viciniSweep(todayAt(17)); expect(shown()).toEqual([]);
  await act(a, "answer", { text: "mine" }); await settle(); pushes.length = 0;
  await viciniSweep(todayAt(18));
  const mine = shown().filter((x) => [ta, tb, tc].includes(x.token));
  expect(mine.map((x) => x.token)).toEqual([tb, tc]);
  expect(mine[0]).toMatchObject({ topic: "ai.nearune.vicini", title: "Your turn: 1 of 3 have answered", body: "Answer today's question to see what they said.", badge: 2, url: "/c/" + a.id });
  expect(mine[1]).toMatchObject({ kind: "fcm", channel: "vicini", title: "T Your turn: 1/3 have answered", body: "T Answer today's question to see what they said." });
  pushes.length = 0; await viciniSweep(todayAt(19)); expect(shown()).toEqual([]);
});

test("nobody has answered: names the group, which is never sent to the translator", async () => {
  const [a, b] = await makeGroup(["Ana", "Ben"], "friends", ["fr", "en"]);
  await changeGroup(a.id, (g) => { g.name = "Zanzibar $& crew"; });
  const ta = await phoneOn(a), tb = await phoneOn(b);
  await viciniSweep(todayAt(18));
  expect(shown().find((x) => x.token === tb)).toMatchObject({ title: "Today's question is waiting", body: "Be the first in Zanzibar $& crew to answer." });
  expect(shown().find((x) => x.token === ta)).toMatchObject({ title: "T Today's question is waiting", body: "T Be the first in Zanzibar $& crew to answer." });
  expect(net.asked).not.toContain("Zanzibar");
});

test("stops after 5 in a row, starts again after an answer; not at 9 PM, not alone", async () => {
  const [a, b] = await makeGroup(["Ana", "Ben"]); const t = await phoneOn(b);
  const got = () => shown().filter((x) => x.token === t).length;
  await viciniSweep(todayAt(21)); expect(got()).toBe(0);
  for (let i = 0; i < 8; i++) { await viciniSweep(todayAt(18)); await backdate(a.id, i); }
  expect(got()).toBe(5);
  await changeGroup(a.id, (g) => { g.answers["2026-01-01"] = { [b.mid]: { text: "x", at: "" } }; });
  await viciniSweep(todayAt(18)); expect(got()).toBe(6);
  const [solo] = await makeGroup(["Solo"]); const ts = await phoneOn(solo);
  await viciniSweep(todayAt(18)); expect(shown().some((x) => x.token === ts)).toBe(false);
});

test("Everyone's in: once, to everyone but the last to answer; icon numbers follow", async () => {
  const [a, b, c] = await makeGroup(["Ana", "Ben", "Cy"], "friends", ["en", "de", "en"]);
  const ta = await phoneOn(a), tb = await phoneOn(b), tc = await phoneOn(c); await settle();
  expect(pushes.filter((x) => x.token === ta).pop()!.badge).toBe(3); pushes.length = 0;
  await act(a, "answer", { text: "1" }); await settle();
  expect(shown()).toEqual([]); expect(pushes.filter((x) => x.token === tc).pop()!.badge).toBe(2);
  await act(b, "answer", { text: "2" }); await settle(); pushes.length = 0;
  const d = (await act(c, "answer", { text: "3" })).d; await settle();
  expect(d.days).toEqual({ complete: true, streak: 1, total: 1 });
  expect(shown().map((x) => x.token).sort()).toEqual([ta, tb].sort());
  expect(shown().find((x) => x.token === ta)).toMatchObject({ title: "Everyone's in", body: "See what everyone in Test crew said today.", badge: 0 });
  expect(shown().find((x) => x.token === tb)!.title).toBe("T Everyone's in");
  expect(pushes.filter((x) => x.token === tc).pop()!.badge).toBe(0); expect(net.news.join()).toContain("everyone answered for the first time");
  pushes.length = 0; await act(c, "answer", { text: "changed" }); await settle(); expect(pushes).toEqual([]);
});

test("a complete day stays complete when someone joins or leaves; one person alone never completes one", async () => {
  const [a, b] = await makeGroup(["Ana", "Ben"]);
  expect((await act(a, "answer", { text: "1" })).d.days).toEqual({ complete: false, streak: 0, total: 0 });
  await act(b, "answer", { text: "2" });
  const d = await joinGroup(a.id, (await state(a)).invite.split("/j/")[1], "Dee");
  expect((await state(d)).days).toEqual({ complete: true, streak: 1, total: 1 });
  await act(b, "leave"); await act(d, "leave"); expect((await state(a)).days.total).toBe(1);
  const [solo] = await makeGroup(["Solo"]); expect((await act(solo, "answer", { text: "x" })).d.days.total).toBe(0);
});

test("phones: bad tokens refused, one phone has one owner, off works, removed apps are forgotten", async () => {
  const [a, b] = await makeGroup(["Ana", "Ben"]);
  for (const x of [{}, { kind: "apns", token: "zz" }, { kind: "fcm", token: "short" }, { kind: "web", token: "x".repeat(40) }]) expect((await act(a, "push", x)).status).toBe(400);
  const t = await phoneOn(a); await act(b, "push", { kind: "apns", token: t });
  let g = (await readGroup(a.id))!; expect(g.members[a.mid].push).toBeUndefined(); expect(g.members[b.mid].push!.length).toBe(1);
  await act(b, "push", { off: true, token: t }); g = (await readGroup(a.id))!; expect(g.members[b.mid].push).toBeUndefined();
  const t2 = await phoneOn(b); await settle(); gone.add(t2);
  await act(a, "answer", { text: "1" }); await settle(); g = (await readGroup(a.id))!; expect(g.members[b.mid].push).toBeUndefined();
  for (let i = 0; i < 5; i++) await phoneOn(a); expect((await readGroup(a.id))!.members[a.mid].push!.length).toBe(3);
  expect(JSON.stringify(await state(b))).not.toContain(t2);
});

test("a phone in two groups shows both groups' numbers added up", async () => {
  const [a] = await makeGroup(["Ana", "Ben"]), [x] = await makeGroup(["Ana", "Cy", "Dee"]); const t = hex();
  for (const p of [a, x]) await act(p, "push", { kind: "apns", token: t });
  await settle(); expect(pushes.filter((p) => p.token === t).pop()!.badge).toBe(5);
});

test("paused groups are never nudged", async () => {
  const [a, b] = await makeGroup(["Ana", "Ben"]); const t = await phoneOn(b); await settle(); pushes.length = 0;
  process.env.VICINI_DUE_GROUPS = a.id;
  try { await viciniSweep(todayAt(18)); expect(shown().some((x) => x.token === t)).toBe(false); } finally { delete process.env.VICINI_DUE_GROUPS; }
});

test("Nearune's own pushes are unchanged", async () => {
  const token = hex();
  await sendPush({ kind: "apns", token }, { title: "Hi", body: "there", badge: 4 }); await sendPush({ kind: "fcm", token: "nearune-android-token" }, { body: "x", badge: 0 });
  expect(pushes.slice(-2)).toEqual([{ kind: "apns", token, topic: "com.nearune.app", title: "Hi", body: "there", badge: 4, url: undefined }, { kind: "fcm", token: "nearune-android-token", title: "Nearune", body: "x", url: undefined, channel: "nearune" }]);
});

test("Slack names the group; the admin table escapes names", async () => {
  const [a] = await makeGroup(["Ana", "Ben"]); await settle();
  expect(net.news[0]).toContain("Ana started *Test crew* (Friends, 1/6, " + a.id + ")"); expect(net.news[1]).toContain("Ben joined *Test crew* (Friends, 2/6");
  const h = groupsHtml([{ id: "x", name: "<b>hi", type: "Family", count: 3, max: 6, people: ["<i>Al, Rome"], createdAt: "2026-12-15T00:00:00Z", lastActive: null, days: 2, phones: 1, reports: 1 }]);
  expect(h).toContain("Group (3/6)"); expect(h).toContain("&lt;b&gt;hi"); expect(h).not.toContain("<i>Al"); expect(groupsHtml([])).toBe("");
});

test("someone joins: everyone already in hears '<name> has joined <group>'; names never translated, the newcomer hears nothing", async () => {
  const [a, b] = await makeGroup(["Ana", "Ben"], "friends", ["en", "es"]);
  await changeGroup(a.id, (g) => { g.name = "The $& Book Club"; });
  const ta = await phoneOn(a), tb = await phoneOn(b); await settle(); pushes.length = 0; net.asked = "";
  const d = await joinGroup(a.id, (await state(a)).invite.split("/j/")[1], "Dee $1"); await settle();
  expect(shown().map((x) => x.token).sort()).toEqual([ta, tb].sort());
  expect(shown().find((x) => x.token === ta)).toMatchObject({ title: "Dee $1 has joined The $& Book Club", body: "Tap to see their card.", url: "/c/" + a.id });
  expect(shown().find((x) => x.token === tb)).toMatchObject({ title: "T Dee $1 has joined The $& Book Club" });
  expect(net.asked).not.toContain("Dee"); expect(net.asked).not.toContain("Book Club");
  expect(d.mid).toBeTruthy();
});
