// Voice of the day, the Thruple guessing game: consent, secrecy, guesses, points and the next day.
import { expect, test } from "bun:test";
import { act, call, eleven, joinGroup, makeGroup, state, type Phone } from "./harness";
import { changeGroup, dayOf, readGroup } from "../../src/circle";
import { shiftDay } from "../../src/circle-days";

const sample = "data:audio/m4a;base64," + Buffer.alloc(5000).toString("base64");
const record = (p: Phone) => act(p, "voice-record", { dataUrl: sample, agreed: true });
const join = (p: Phone) => act(p, "voice-game", { join: true, agreed: true });
const speak = (p: Phone, b: any) => call("POST", "/circle/api/g/" + p.id + "/speak", { what: "game", ...b }, p);
const round = async (p: Phone) => (await readGroup(p.id))!.voiceGame!.round!;
async function playing(langs: string[] = []) {
  const ps = await makeGroup(["Ana", "Ben", "Cy"], "thruple", langs);
  for (const p of ps) { await record(p); await join(p); }
  const r = await round(ps[0]);
  return { ps, r, star: ps.find((p) => p.mid === r.mid)!, two: ps.filter((p) => p.mid !== r.mid) };
}
const nextDay = (p: Phone) => changeGroup(p.id, (g) => { g.voiceGame!.round!.day = shiftDay(dayOf(g), -1); });

test("only in a Thruple, only after recording and agreeing, and only once all three are in", async () => {
  const [f] = await makeGroup(["A", "B", "C"]); await record(f); expect((await state(f)).voiceGame).toBeNull(); expect((await join(f)).status).toBe(409);
  const [a, b, c] = await makeGroup(["Ana", "Ben", "Cy"], "thruple");
  expect((await state(a)).voiceGame).toMatchObject({ joined: false, count: 0, round: null });
  expect((await join(a)).status).toBe(409); await record(a); expect((await state(a)).voiceGame.joined).toBe(false); // recording alone isn't agreeing
  expect((await act(a, "voice-game", { join: true })).status).toBe(400);
  expect((await join(a)).d.voiceGame).toMatchObject({ joined: true, count: 1, round: null });
  await record(b); await join(b); await record(c); expect((await state(a)).voiceGame.round).toBeNull(); expect((await speak(a, {})).status).toBe(404);
  expect((await join(c)).d.voiceGame.round).toMatchObject({ mine: null, reveal: null });
});

test("nothing sent before the answer says whose voice it is", async () => {
  for (let i = 0; i < 12; i++) {
    const { r, star, two } = await playing();
    const [x, y] = await Promise.all(two.map(async (p) => (await state(p)).voiceGame)); expect(x).toEqual(y); expect(x.round).toEqual({ day: r.day, you: false, mine: null, waiting: null, reveal: null }); expect(x.last).toBeNull();
    const s = (await state(star)).voiceGame.round; expect(s.you).toBe(true); expect(s.waiting.sort()).toEqual(two.map((p) => p.mid).sort());
    const g = (await act(two[0], "voice-guess", { day: r.day, who: star.mid })).d; expect(g.voiceGame.round).toEqual({ day: r.day, you: false, mine: star.mid, waiting: null, reveal: null });
    const st = JSON.stringify((await state(two[1])).voiceGame); for (const p of [star, ...two]) expect(st).not.toContain(p.mid);
    expect((await act(star, "voice-guess", { day: r.day, who: two[0].mid })).status).toBe(400);
  }
});

test("the voice reads the question in a language nobody reads, then in your own; paid once", async () => {
  const { r, star, two } = await playing(["en", "it", "fr"]); expect(["en", "it", "fr"]).not.toContain(r.lang);
  const g = (await readGroup(star.id))!, id = g.members[star.mid].voice!.id; eleven.read = [];
  for (const p of [...two, star]) expect((await speak(p, { day: r.day })).status).toBe(200);
  await speak(two[0], { day: r.day, translated: true }); // not before the answer is out
  expect(eleven.read.length).toBe(1); expect(eleven.read[0].voice).toBe(id); expect(eleven.read[0].text).toMatch(/^T /);
  for (const p of two) await act(p, "voice-guess", { day: r.day, who: star.mid });
  for (const p of [star, ...two]) await speak(p, { day: r.day, translated: true });
  expect(eleven.read.length).toBeGreaterThan(1); for (const x of eleven.read) expect(x.voice).toBe(id);
  expect((await speak(two[0], { day: "2020-01-01" })).status).toBe(409);
});

test("one guess each, the answer when both are in, and 100 points in trivia for a right one", async () => {
  const { ps, r, star, two } = await playing();
  expect((await act(two[0], "voice-guess", { day: r.day, who: two[0].mid })).status).toBe(400); expect((await act(two[0], "voice-guess", { day: r.day, who: "nobody" })).status).toBe(400);
  await act(two[0], "voice-guess", { day: r.day, who: star.mid }); await act(two[0], "voice-guess", { day: r.day, who: two[1].mid }); // the first one counts
  const d = (await act(two[1], "voice-guess", { day: r.day, who: two[0].mid })).d.voiceGame.round;
  expect(d.reveal).toEqual({ mid: star.mid, guesses: { [two[0].mid]: star.mid, [two[1].mid]: two[0].mid } });
  expect((await readGroup(star.id))!.voiceGame!.bank).toEqual({ [two[0].mid]: 100 }); // trivia isn't open yet, so the points wait
  for (const p of ps) await act(p, "answer", { text: "hi" });
  const s = await state(star); expect(s.game.open).toBe(true); expect(s.game.totals).toEqual({ [two[0].mid]: 100 }); await state(two[0]); expect((await state(star)).game.totals).toEqual({ [two[0].mid]: 100 });
});

test("points never change a winner that's already announced", async () => {
  const { ps, r, star, two } = await playing(); for (const p of ps) await act(p, "answer", { text: "hi" });
  let g = (await state(star)).game;
  for (let i = 0; i < 3; i++) { for (const p of ps) g = (await act(p, "game", { round: g.round, picks: [0, 0, 0, 0, 0] })).d.game; if (i < 2) g = (await act(star, "game", { next: true, round: g.round })).d.game; }
  const before = g; expect(g.winners.length).toBe(3);
  for (const p of two) await act(p, "voice-guess", { day: r.day, who: star.mid });
  g = (await state(star)).game; expect(g.totals).toEqual(before.totals); expect(g.winners).toEqual(before.winners);
  g = (await act(star, "game", { next: true, round: g.round })).d.game; g = (await state(star)).game; expect(g.totals).toEqual({ [two[0].mid]: 100, [two[1].mid]: 100 });
});

test("the next day brings a new voice and yesterday's answer; everyone gets turns, never certain", async () => {
  const { ps, r, star, two } = await playing(); await act(two[0], "voice-guess", { day: r.day, who: star.mid });
  await nextDay(star); const v = (await state(two[1])).voiceGame;
  expect(v.last).toEqual({ mid: star.mid, guesses: { [two[0].mid]: star.mid } }); expect(v.round).toMatchObject({ mine: null, reveal: null });
  expect((await act(two[1], "voice-guess", { day: shiftDay(r.day, -5), who: star.mid })).status).toBe(409);
  const seen: string[] = []; for (let i = 0; i < 60; i++) { await nextDay(star); await state(star); seen.push((await round(star)).mid); }
  for (const p of ps) expect(Math.abs(seen.filter((m) => m === p.mid).length - 20)).toBeLessThanOrEqual(2);
  let thirds = 0, known = 0; for (let i = 2; i < 60; i += 3) { thirds++; if (new Set(seen.slice(i - 2, i + 1)).size === 3) known++; } expect(known).toBeLessThan(thirds);
});

test("stopping, deleting the voice, leaving and blocking all take the voice out at once", async () => {
  for (const how of ["stop", "delete", "leave"]) {
    const { star, two } = await playing();
    if (how === "stop") expect((await act(star, "voice-game", { join: false })).d.voiceGame).toMatchObject({ joined: false, count: 2, round: null }); else await act(star, how === "delete" ? "voice-delete" : "leave");
    expect((await state(two[0])).voiceGame?.round || null).toBeNull(); expect((await speak(two[0], { day: (await readGroup(star.id))!.order.length + "" })).status).toBe(404); expect(JSON.stringify((await readGroup(star.id))!.voiceGame?.round || null)).not.toContain(star.mid);
  }
  const { r, star, two } = await playing(); await act(two[0], "block", { who: star.mid, blocked: true });
  expect((await state(two[0])).voiceGame).toBeNull(); expect((await speak(two[0], { day: r.day })).status).toBe(404); expect((await act(two[0], "voice-guess", { day: r.day, who: star.mid })).status).toBe(409);
  expect((await state(two[1])).voiceGame.round).toMatchObject({ reveal: null }); // nobody else can tell
  const again = await playing(); await record(again.star); expect((await state(again.star)).voiceGame).toMatchObject({ joined: true, round: { you: true } }); // a new recording stays in the game
});

test("a reviewers' demo Thruple: record, join, guess, see the answer", async () => {
  const [m, l] = await makeGroup(["Maya", "Leo"], "thruple"); const token = (await state(m)).invite.split("/j/")[1]; process.env.VICINI_DEMO_GROUPS = m.id + ":2";
  try { for (let i = 0; i < 4; i++) {
    const r = await joinGroup(m.id, token, "Reviewer" + i); expect((await state(r)).voiceGame).toMatchObject({ joined: false, count: 2, round: null });
    await record(r); const v = (await join(r)).d.voiceGame; expect(v.round).toMatchObject({ you: false, mine: null }); expect((await speak(r, { day: v.round.day })).status).toBe(200);
    const d = (await act(r, "voice-guess", { day: v.round.day, who: m.mid })).d.voiceGame.round; expect([m.mid, l.mid]).toContain(d.reveal.mid); expect((await speak(r, { day: v.round.day, translated: true })).status).toBe(200);
  } } finally { delete process.env.VICINI_DEMO_GROUPS; }
});
