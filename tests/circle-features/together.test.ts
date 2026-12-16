import { expect, test } from "bun:test";
import { act, call, dataUrl, eleven, jpeg, joinGroup, makeGroup, pushes, state, type Phone } from "./harness";
import { changeGroup, dayOf, readGroup } from "../../src/circle";
import { leaveTurn, settleTurn, shiftDay, turnOf } from "../../src/circle-days";
import { linesFor } from "../../src/circle-nhie";
import { hourIn, viciniSweep } from "../../src/circle-notify";

const game = async (p: Phone) => (await act(p, "nhie", undefined, "GET")).d;
const answerOf = (s: any, p: Phone) => s.answers.find((a: any) => a.mid === p.mid);
const sample = "data:audio/m4a;base64," + Buffer.alloc(5000, 7).toString("base64");
const speak = (p: Phone, b: any) => call("POST", "/circle/api/g/" + p.id + "/speak", b, p);
const paused = async (id: string, f: () => Promise<void>) => { process.env.VICINI_DUE_GROUPS = id; try { await f(); } finally { delete process.env.VICINI_DUE_GROUPS; } };

test("Never Have I Ever: hidden until you answer, then a tally; next once everyone has answered", async () => {
  const [a, b, c] = await makeGroup(["Ana", "Ben", "Cy"], "friends", ["en", "es", "en"]);
  const first = await game(a); expect(first).toMatchObject({ round: 1, mine: null, tally: null, waitingFor: null, answered: 0, count: 3, canNext: false });
  const es = await game(b); expect(es.text).toBe("T " + first.text); expect(es.textEn).toBe(first.text);
  await act(a, "nhie-vote", { round: 1, choice: "have" });
  expect(await game(b)).toMatchObject({ answered: 1, tally: null, waitingFor: null }); expect((await game(b)).scores.every((s: any) => s.have === 0)).toBe(true);
  expect((await act(b, "nhie-vote", { round: 1, choice: "never" })).d).toMatchObject({ tally: { have: [a.mid], never: [b.mid] }, waitingFor: [c.mid], canNext: false });
  expect((await act(b, "nhie-vote", { round: 1, choice: "have" })).d.mine).toBe("never"); // no changing it after seeing the others
  expect((await act(a, "nhie-next", { round: 1 })).d.round).toBe(1);
  expect((await act(c, "nhie-vote", { round: 1, choice: "have" })).d.canNext).toBe(true);
  await Promise.all([act(a, "nhie-next", { round: 1 }), act(b, "nhie-next", { round: 1 })]);
  const g = await game(a); expect(g.round).toBe(2); expect(g.text).not.toBe(first.text); expect(g.history[0]).toMatchObject({ round: 1, have: [a.mid, c.mid], never: [b.mid] });
  expect(g.scores.find((s: any) => s.mid === a.mid)).toEqual({ mid: a.mid, have: 1, of: 1 });
  expect((await act(a, "nhie-vote", { round: 1, choice: "never" })).d.mine).toBeNull(); expect((await act(a, "nhie-vote", { round: 2, choice: "maybe" })).status).toBe(400);
  const d = await joinGroup(a.id, (await state(a)).invite.split("/j/")[1], "Dee"); expect((await game(d)).history).toEqual([]);
});

test("Never Have I Ever: one person away never stops it; lines never say you; blocked and gone people drop out", async () => {
  for (const t of ["friends", "family", "thruple"] as const) { expect(linesFor(t).length).toBeGreaterThan(15); expect(linesFor(t).filter((x) => /\byou/i.test(x))).toEqual([]); }
  const [a, b, c] = await makeGroup(["Ana", "Ben", "Cy"]); await game(a);
  await act(a, "nhie-vote", { round: 1, choice: "have" }); await act(b, "nhie-vote", { round: 1, choice: "never" });
  await changeGroup(a.id, (g) => { g.nhie!.day = shiftDay(dayOf(g), -1); }); expect((await game(a)).canNext).toBe(true);
  await act(a, "block", { who: b.mid, blocked: true }); const v = await game(a); expect(v.tally).toEqual({ have: [a.mid], never: [] }); expect(v.scores.map((s: any) => s.mid)).toEqual([a.mid, c.mid]);
  await act(b, "leave"); expect(JSON.stringify((await readGroup(a.id))!.nhie)).not.toContain(b.mid);
  await paused(a.id, async () => { expect((await act(c, "nhie", undefined, "GET")).status).toBe(200); expect((await act(c, "nhie-vote", { round: 1, choice: "have" })).status).toBe(402); });
});

test("voice: agree first, no names sent, reads only that member's own words", async () => {
  const [a, b] = await makeGroup(["Ana", "Ben"], "friends", ["en", "es"]);
  expect((await act(a, "voice-record", { dataUrl: sample })).status).toBe(400); expect(eleven.voices.size).toBe(0);
  expect((await act(a, "voice-record", { dataUrl: "data:audio/m4a;base64,AAAA", agreed: true })).status).toBe(400);
  const s = (await act(a, "voice-record", { dataUrl: sample, agreed: true })).d; const id = [...eleven.voices.keys()][0];
  expect(s.members[0].hasVoice).toBe(true); expect(JSON.stringify(s)).not.toContain(id); expect(eleven.voices.get(id)).toBe("vicini-" + a.id + "-" + a.mid);
  await act(a, "answer", { text: "Pancakes" });
  expect((await speak(b, { who: a.mid, what: "answer" })).status).toBe(404); // not before Ben answers
  await act(b, "answer", { text: "Tortilla" }); eleven.read = [];
  const r = await speak(b, { who: a.mid, what: "answer", text: "Something Ana never said" });
  expect(r.headers.get("x-vicini-voice")).toBe("own"); expect(eleven.read).toEqual([{ voice: id, text: "Pancakes" }]);
  await speak(b, { who: a.mid, what: "answer" }); expect(eleven.read.length).toBe(1); // played again, paid once
  await speak(b, { who: a.mid, what: "answer", translated: true }); expect(eleven.read[1]).toEqual({ voice: id, text: "[es] Pancakes" });
  expect((await speak(b, { who: a.mid, what: "text", text: "A story" })).headers.get("x-vicini-voice")).toBe("stock"); expect(eleven.read[2].voice).toBe("stock");
  expect((await speak(a, { who: b.mid, what: "answer" })).headers.get("x-vicini-voice")).toBe("stock");
  for (const x of [{ who: "__proto__", what: "answer" }, { who: a.mid, what: "keyHash" }, { what: "text", text: " " }]) expect((await speak(b, x)).status).toBe(404);
});

test("voice: gone from ElevenLabs when re-recorded, deleted, removed or left", async () => {
  eleven.voices.clear(); const [a, b, c] = await makeGroup(["Ana", "Ben", "Cy"]);
  for (const p of [a, a, b, c]) await act(p, "voice-record", { dataUrl: sample, agreed: true });
  expect(eleven.voices.size).toBe(3);
  expect((await act(a, "voice-delete")).d.members[0].hasVoice).toBe(false); expect(eleven.voices.size).toBe(2);
  await act(a, "remove", { mid: b.mid }); expect(eleven.voices.size).toBe(1); await act(c, "leave"); expect(eleven.voices.size).toBe(0);
});

test("comments: after answering, translated, warned first, yours to delete, gone when you leave", async () => {
  const [a, b, c] = await makeGroup(["Ana", "Ben", "Cy"], "friends", ["en", "es", "en"]); await act(a, "answer", { text: "one" });
  expect((await act(b, "comment", { who: a.mid, text: "hi" })).status).toBe(403); await act(b, "answer", { text: "two" });
  expect((await act(b, "comment", { who: c.mid, text: "hi" })).status).toBe(404);
  await act(b, "comment", { who: a.mid, text: "love it" }); await act(a, "comment", { who: a.mid, text: "thanks" });
  expect((await state(c)).answers).toBeNull(); expect(JSON.stringify(await state(c))).not.toContain("love it"); await act(c, "answer", { text: "three" });
  const list = answerOf(await state(b), a).comments; expect(list.map((x: any) => [x.name, x.text, x.tr])).toEqual([["Ben", "love it", null], ["Ana", "thanks", "[es] thanks"]]);
  const rude = await act(c, "comment", { who: a.mid, text: "fuck this" }); expect(rude.status).toBe(409); expect(rude.d.confirm).toBe(true); expect(answerOf(await state(a), a).comments.length).toBe(2);
  expect((await act(c, "comment", { who: a.mid, text: "fuck this", confirmed: true })).status).toBe(200); const bad = answerOf(await state(a), a).comments[2].id;
  await act(b, "comment-delete", { id: bad }); expect(answerOf(await state(a), a).comments.length).toBe(3); // not Ben's to delete
  await act(a, "comment-delete", { id: bad }); expect(answerOf(await state(a), a).comments.length).toBe(2); // under Ana's own answer
  await act(c, "block", { who: b.mid, blocked: true }); expect(answerOf(await state(c), a).comments.map((x: any) => x.name)).toEqual(["Ana"]);
  await act(b, "leave"); expect(JSON.stringify((await readGroup(a.id))!.comments)).not.toContain("love it"); await act(a, "leave"); expect((await readGroup(c.id))!.comments).toEqual({ [dayOf((await readGroup(c.id))!)]: {} });
});

test("photo turns: one person a day, in order; joining or leaving skips nobody", () => {
  const d = (n: number) => shiftDay("2026-10-30", n), g: any = { order: ["a", "b", "c"] }; settleTurn(g, d(0));
  expect([0, 1, 2, 3].map((n) => turnOf(g, d(n))!.today)).toEqual(["a", "b", "c", "a"]); expect(turnOf(g, d(2))!.next).toBe("a");
  settleTurn(g, d(1)); g.order.push("d"); expect([1, 2, 3, 4].map((n) => turnOf(g, d(n))!.today)).toEqual(["b", "c", "d", "a"]);
  leaveTurn(g, "b", d(1)); g.order = ["a", "c", "d"]; expect([1, 2, 3].map((n) => turnOf(g, d(n))!.today)).toEqual(["c", "d", "a"]);
  leaveTurn(g, "a", d(1)); g.order = ["c", "d"]; expect(turnOf(g, d(1))!.today).toBe("c"); expect(turnOf({ order: ["a"] }, d(1))).toBeNull();
});

test("photo invitation: 9 AM, only whoever's turn it is, once, not if they already shared", async () => {
  const [a, b] = await makeGroup(["Ana", "Ben"], "friends", ["en", "de"]); const tok: Record<string, string> = {}, LA = "America/Los_Angeles";
  for (const p of [a, b]) await act(p, "push", { kind: "apns", token: tok[p.mid] = Buffer.from(p.mid.repeat(4)).toString("hex") });
  const day = (t: number) => new Intl.DateTimeFormat("en-CA", { timeZone: LA }).format(t), now = Date.now();
  const at = (h: number, plus = 0) => { for (let t = now - 86400000; t < now + 86400000; t += 600000) if (day(t) === day(now) && hourIn(LA, t) === h) return t + plus * 86400000; return 0; };
  const asked = () => pushes.filter((x) => /show the group/.test(x.title || "") && Object.values(tok).includes(x.token)); pushes.length = 0;
  expect((await state(b)).turn).toEqual({ today: a.mid, next: b.mid });
  await viciniSweep(at(8)); expect(asked()).toEqual([]); await viciniSweep(at(9)); await viciniSweep(at(10));
  expect(asked()).toMatchObject([{ token: tok[a.mid], title: "It's your turn to show the group your day", body: "Share a photo or video with Test crew." }]);
  await viciniSweep(at(9, 1)); expect(asked().length).toBe(2); expect(asked()[1]).toMatchObject({ token: tok[b.mid], title: "T It's your turn to show the group your day", body: "T Share a photo or video with Test crew." });
  const [x, y] = await makeGroup(["Xi", "Yo"]); await act(x, "push", { kind: "apns", token: "ab".repeat(32) }); await act(x, "photo-upload", { dataUrl: dataUrl(jpeg()) });
  await viciniSweep(at(9)); expect(pushes.some((p) => p.token === "ab".repeat(32) && p.title)).toBe(false); void y;
});
