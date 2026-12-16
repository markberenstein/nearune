import { expect, test } from "bun:test";
import { act, call, dataUrl, jpeg, joinGroup, makeGroup, net, state, type Phone } from "./harness";
import { changeGroup, dayOf, readGroup } from "../../src/circle";
import { LOAD_WAIT, endRound, ensureLoader, startRound } from "../../src/circle-puzzle";
import { shiftDay } from "../../src/circle-days";

const pic = (question: string, answer: string, fill = 1) => ({ dataUrl: dataUrl(jpeg(fill)), question, answer });
const puz = async (p: Phone) => (await act(p, "puzzle", undefined, "GET")).d;
const image = (p: Phone, id: string) => call("GET", "/circle/api/g/" + p.id + "/puzzle-image?id=" + id, undefined, p);
/** Puts the turn on someone, so a test knows who loads. */
const turn = (p: Phone) => changeGroup(p.id, (g) => { (g.puzzle ||= { solved: 0 }).loader = { mid: p.mid, at: new Date().toISOString() }; });
const load = async (p: Phone, q: string, a: string, fill = 1) => { await turn(p); const r = await act(p, "puzzle-add", { picture: pic(q, a, fill) }); expect(r.status).toBe(200); return r.d; };
/** As if everyone had answered on the last n days, and the picture went up on the first. */
const pastDays = (id: string, n: number) => changeGroup(id, (g) => {
  const today = dayOf(g); g.days = Array.from({ length: n }, (_, i) => shiftDay(today, i - n));
  if (g.puzzle?.current) g.puzzle.current.start = g.days[0];
});

test("the app picks who loads: the same person for everyone, nobody else can, told on the main page", async () => {
  const ps = await makeGroup(["Ana", "Ben", "Cy"]); const views = await Promise.all(ps.map(puz));
  const mid = views[0].loader.mid; expect(new Set(views.map((v) => v.loader.mid)).size).toBe(1); expect(views.filter((v) => v.loader.mine).length).toBe(1);
  const one = ps.find((p) => p.mid === mid)!, other = ps.find((p) => p.mid !== mid)!;
  expect((await state(one)).puzzleTurn).toBe(true); expect((await state(other)).puzzleTurn).toBe(false);
  expect((await act(other, "puzzle-add", { picture: pic("a", "b") })).status).toBe(403);
  const d = (await act(one, "puzzle-add", { picture: pic("a", "b") })).d; expect(d.current.by).toBe(mid); expect(d.loader).toBeNull();
  expect((await act(one, "puzzle-add", { picture: pic("c", "d") })).status).toBe(409); expect((await state(one)).puzzleTurn).toBe(false);
});

test("300 rounds: never the same person twice in a row, and everyone gets turns", async () => {
  for (const names of [["A", "B"], ["A", "B", "C"], ["A", "B", "C", "D", "E", "F"]]) {
    const ps = await makeGroup(names); const g = structuredClone((await readGroup(ps[0].id))!); const seen: Record<string, number> = {}; let last = "";
    ensureLoader(g);
    for (let i = 0; i < 300; i++) { const mid = g.puzzle!.loader!.mid; expect(mid).not.toBe(last); seen[mid] = (seen[mid] || 0) + 1; last = mid; startRound(g, { id: "p" + i, by: mid, question: "q", answer: "a" }, dayOf(g)); endRound(g); }
    expect(Object.keys(seen).length).toBe(names.length); for (const n of Object.values(seen)) expect(n).toBeGreaterThan(300 / names.length / 3);
  }
});

test("alone: no turn until someone joins; no picture after 3 days: someone else's turn; the picked person leaves: someone else's turn", async () => {
  const [a] = await makeGroup(["Ana"]); expect((await puz(a)).loader).toBeNull(); const token = (await state(a)).invite.split("/j/")[1];
  const b = await joinGroup(a.id, token, "Ben"), c = await joinGroup(a.id, token, "Cy"); expect((await puz(a)).loader).toBeTruthy();
  await turn(b); const g = structuredClone((await readGroup(a.id))!); const t0 = Date.parse(g.puzzle!.loader!.at);
  expect(ensureLoader(g, t0 + LOAD_WAIT - 1000)).toBe(false); expect(ensureLoader(g, t0 + LOAD_WAIT + 1)).toBe(true); expect(g.puzzle!.loader!.mid).not.toBe(b.mid);
  await act(b, "leave"); expect([a.mid, c.mid]).toContain((await puz(a)).loader.mid);
});

test("one piece per complete day, the answer stays secret, guesses open to all but the loader", async () => {
  const [a, b, c] = await makeGroup(["Ana", "Ben", "Cy"], "friends", ["en", "es", "en"]);
  expect((await puz(a)).current).toBeNull();
  const up = await load(a, "Where is this?", "Golden Gate Bridge");
  expect(up.current).toMatchObject({ mine: true, canGuess: false, unlocked: 0, answer: "Golden Gate Bridge" }); expect(up.total).toBe(20);
  const id = up.current.id, seen = await puz(b);
  expect(seen.current).toMatchObject({ by: a.mid, question: "Where is this?", questionTr: "[es] Where is this?", answer: null, canGuess: true });
  expect(JSON.stringify(seen)).not.toContain("Golden"); expect(JSON.stringify(await state(b))).not.toContain("Golden");
  for (const p of [a, b, c]) await act(p, "answer", { text: "x" });
  expect((await puz(b)).current.unlocked).toBe(1);
  expect((await act(a, "puzzle-guess", { id, text: "Golden Gate" })).status).toBe(403);
  expect((await act(b, "puzzle-guess", { id, text: "Eiffel Tower" })).d.current).toMatchObject({ solved: false, guessedToday: true, canGuess: false });
  expect((await act(b, "puzzle-guess", { id, text: "Golden Gate" })).status).toBe(409);
  const won = (await act(c, "puzzle-guess", { id, text: "golden gate" })).d;
  expect(won.current).toMatchObject({ solved: true, solvedBy: c.mid, unlocked: 20, revealed: true, answer: "Golden Gate Bridge" }); expect(won.solvedCount).toBe(1);
  expect(won.current.guesses.map((x: any) => x.correct)).toEqual([false, true]);
  const next = (await act(b, "puzzle-next", { id })).d; expect(next.current).toBeNull(); expect([b.mid, c.mid]).toContain(next.loader.mid);
  await act(b, "puzzle-next", { id }); expect((await puz(b)).loader).toEqual((await puz(b)).loader);
  expect((await image(b, id)).status).toBe(404); expect(await Bun.file("./local-circle-" + a.id + "-puzzle-" + id + ".jpg").exists()).toBe(false);
  const who = [a, b, c].find((p) => p.mid === next.loader.mid)!;
  expect((await act(who, "puzzle-add", { picture: pic("Who is it?", "Grandma", 2) })).d.current.unlocked).toBe(2); // today's piece + 1 for the right guess
});

test("streaks speed it up; all 20 pieces reveal it; next only after that", async () => {
  const [a, b] = await makeGroup(["Ana", "Ben"]); const id = (await load(a, "What?", "Cat")).current.id;
  await pastDays(a.id, 6); let v = await puz(b); expect(v.current).toMatchObject({ unlocked: 8, revealed: false, answer: null });
  expect((await act(b, "puzzle-next", { id })).d.current.id).toBe(id);
  await pastDays(a.id, 11); v = await puz(b); expect(v.current).toMatchObject({ unlocked: 20, revealed: true, answer: "Cat", canGuess: false, solved: false });
  expect((await act(b, "puzzle-next", { id })).d).toMatchObject({ current: null, loader: { mid: b.mid, mine: true } });
});

test("the picture: checked first, needs a question and an answer, only members see it, the loader can swap it", async () => {
  const [a, b] = await makeGroup(["Ana", "Ben"]); await turn(a);
  for (const picture of [undefined, pic("", "x"), pic("x", " "), { ...pic("a", "b"), dataUrl: "data:image/png;base64,AAAA" }]) expect((await act(a, "puzzle-add", { picture })).status).toBe(400);
  net.verdict = "BLOCK sexual"; expect((await act(a, "puzzle-add", { picture: pic("a", "b") })).status).toBe(422); net.verdict = "OK";
  expect((await puz(a)).current).toBeNull();
  const id = (await act(a, "puzzle-add", { picture: pic("a", "bcd") })).d.current.id;
  expect((await image(b, id)).status).toBe(200); expect((await image({ ...b, key: "x:y" }, id)).status).toBe(403);
  expect((await act(b, "puzzle-delete", { id })).status).toBe(404); expect((await act(a, "puzzle-delete", { id })).d).toMatchObject({ current: null, loader: { mine: true } });
  expect((await image(a, id)).status).toBe(404); expect((await act(a, "puzzle-add", { picture: pic("a", "b") })).status).toBe(200);
});

test("leaving takes your picture and guesses with you", async () => {
  const [a, b, c] = await makeGroup(["Ana", "Ben", "Cy"]);
  const id = (await load(b, "mine", "one")).current.id; await act(a, "puzzle-guess", { id, text: "nope" });
  await act(b, "leave"); const v = await puz(a); expect(v.current).toBeNull(); expect([a.mid, c.mid]).toContain(v.loader.mid);
  expect(await Bun.file("./local-circle-" + a.id + "-puzzle-" + id + ".jpg").exists()).toBe(false); expect(JSON.stringify((await readGroup(c.id))!.puzzle)).not.toContain(b.mid);
  const next = await load(c, "Cy's", "three"); await act(a, "puzzle-guess", { id: next.current.id, text: "wrong" }); await act(a, "leave");
  expect(JSON.stringify((await readGroup(c.id))!.puzzle)).not.toContain("wrong");
});

test("blocked: their picture, guesses and turn are hidden, for you only; paused: look but don't add", async () => {
  const [a, b, c] = await makeGroup(["Ana", "Ben", "Cy"]); await turn(a); await act(b, "block", { who: a.mid, blocked: true });
  expect((await puz(b)).loader).toEqual({ mid: null, mine: false }); expect((await puz(c)).loader.mid).toBe(a.mid);
  const id = (await load(a, "Where?", "Rome")).current.id;
  expect((await puz(b)).current).toEqual({ hidden: true, unlocked: 0, revealed: false }); expect((await image(b, id)).status).toBe(404); expect((await image(c, id)).status).toBe(200);
  await act(c, "block", { who: b.mid, blocked: true }); await act(b, "puzzle-guess", { id, text: "Oslo" }); expect((await puz(c)).current.guesses).toEqual([]);
  process.env.VICINI_DUE_GROUPS = a.id;
  try { expect((await act(c, "puzzle", undefined, "GET")).status).toBe(200); expect((await act(c, "puzzle-guess", { id, text: "Rome" })).status).toBe(402); expect((await act(a, "puzzle-add", { picture: pic("a", "b") })).status).toBe(402); }
  finally { delete process.env.VICINI_DUE_GROUPS; }
});
