import { expect, test } from "bun:test";
import { act, call, dataUrl, jpeg, makeGroup, net, state, type Phone } from "./harness";
import { changeGroup, dayOf, readGroup } from "../../src/circle";
import { shiftDay } from "../../src/circle-days";

const pic = (question: string, answer: string, fill = 1) => ({ dataUrl: dataUrl(jpeg(fill)), question, answer });
const puz = async (p: Phone) => (await act(p, "puzzle", undefined, "GET")).d;
const image = (p: Phone, id: string) => call("GET", "/circle/api/g/" + p.id + "/puzzle-image?id=" + id, undefined, p);
/** As if everyone had answered on the last n days, and the picture went up on the first. */
const pastDays = (id: string, n: number) => changeGroup(id, (g) => {
  const today = dayOf(g); g.days = Array.from({ length: n }, (_, i) => shiftDay(today, i - n));
  if (g.puzzle?.current) g.puzzle.current.start = g.days[0];
});

test("add, one piece per complete day, the answer stays secret, guesses open to all but the uploader", async () => {
  const [a, b, c] = await makeGroup(["Ana", "Ben", "Cy"], "friends", ["en", "es", "en"]);
  expect((await puz(a)).current).toBeNull();
  const up = await act(a, "puzzle-add", { pictures: [pic("Where is this?", "Golden Gate Bridge"), pic("Who is it?", "Grandma", 2)] });
  expect(up.d.current).toMatchObject({ mine: true, canGuess: false, unlocked: 0, answer: "Golden Gate Bridge" }); expect(up.d.mineWaiting.length).toBe(1);
  const id = up.d.current.id, seen = await puz(b);
  expect(seen.current).toMatchObject({ by: a.mid, question: "Where is this?", questionTr: "[es] Where is this?", answer: null, canGuess: true }); expect(seen.waiting).toBe(1);
  expect(JSON.stringify(seen)).not.toContain("Golden"); expect(JSON.stringify(seen)).not.toContain("Grandma"); expect(JSON.stringify(await state(b))).not.toContain("Golden");
  for (const p of [a, b, c]) await act(p, "answer", { text: "x" });
  expect((await puz(b)).current.unlocked).toBe(1);
  expect((await act(a, "puzzle-guess", { id, text: "Golden Gate" })).status).toBe(403);
  expect((await act(b, "puzzle-guess", { id, text: "Eiffel Tower" })).d.current).toMatchObject({ solved: false, guessedToday: true, canGuess: false });
  expect((await act(b, "puzzle-guess", { id, text: "Golden Gate" })).status).toBe(409);
  const won = (await act(c, "puzzle-guess", { id, text: "golden gate" })).d;
  expect(won.current).toMatchObject({ solved: true, solvedBy: c.mid, unlocked: 20, revealed: true, answer: "Golden Gate Bridge" }); expect(won.solvedCount).toBe(1);
  expect(won.current.guesses.map((x: any) => x.correct)).toEqual([false, true]);
  const next = (await act(b, "puzzle-next", { id })).d;
  expect(next.current.question).toBe("Who is it?"); expect(next.current.unlocked).toBe(2); // today's piece + 1 for the right guess
  await act(b, "puzzle-next", { id }); expect((await puz(b)).current.question).toBe("Who is it?");
  expect((await image(b, id)).status).toBe(404);
});

test("streaks speed it up; all 20 pieces reveal it; next only after that", async () => {
  const [a, b] = await makeGroup(["Ana", "Ben"]); const id = (await act(a, "puzzle-add", { pictures: [pic("What?", "Cat")] })).d.current.id;
  await pastDays(a.id, 6); let v = await puz(b); expect(v.current).toMatchObject({ unlocked: 8, revealed: false, answer: null });
  expect((await act(b, "puzzle-next", { id })).d.current.id).toBe(id);
  await pastDays(a.id, 11); v = await puz(b); expect(v.current).toMatchObject({ unlocked: 20, revealed: true, answer: "Cat", canGuess: false, solved: false });
  expect((await act(b, "puzzle-next", { id })).d.current).toBeNull();
});

test("pictures: checked first, need a question and an answer, only members, only the one on show", async () => {
  const [a, b] = await makeGroup(["Ana", "Ben"]);
  for (const pictures of [[], undefined, [pic("", "x")], [pic("x", " ")], [{ ...pic("a", "b"), dataUrl: "data:image/png;base64,AAAA" }], Array(11).fill(pic("a", "b"))]) expect((await act(a, "puzzle-add", { pictures })).status).toBe(400);
  net.verdict = "BLOCK sexual"; expect((await act(a, "puzzle-add", { pictures: [pic("a", "b")] })).status).toBe(422); net.verdict = "OK";
  expect((await puz(a)).current).toBeNull();
  const d = (await act(a, "puzzle-add", { pictures: [pic("a", "bcd"), pic("c", "d")] })).d, waiting = d.mineWaiting[0].id;
  expect((await image(b, d.current.id)).status).toBe(200); expect((await image(b, waiting)).status).toBe(404); expect((await image(a, waiting)).status).toBe(200);
  expect((await image({ ...b, key: "x:y" }, d.current.id)).status).toBe(403);
  expect((await act(b, "puzzle-delete", { id: waiting })).status).toBe(404); expect((await act(a, "puzzle-delete", { id: waiting })).d.waiting).toBe(0);
  expect((await image(a, waiting)).status).toBe(404);
});

test("leaving takes your pictures and guesses with you", async () => {
  const [a, b, c] = await makeGroup(["Ana", "Ben", "Cy"]);
  const first = (await act(b, "puzzle-add", { pictures: [pic("mine", "one"), pic("mine too", "two")] })).d; await act(c, "puzzle-add", { pictures: [pic("Cy's", "three")] });
  await act(a, "puzzle-guess", { id: first.current.id, text: "nope" }); const ids = [first.current.id, first.mineWaiting[0].id];
  await act(b, "leave"); const v = await puz(a); expect(v.current).toMatchObject({ by: c.mid, question: "Cy's", unlocked: 0 }); expect(v.waiting).toBe(0);
  for (const id of ids) expect(await Bun.file("./local-circle-" + a.id + "-puzzle-" + id + ".jpg").exists()).toBe(false);
  await act(a, "puzzle-guess", { id: v.current.id, text: "wrong" }); await act(a, "leave");
  expect(JSON.stringify((await readGroup(c.id))!.puzzle)).not.toContain("wrong");
});

test("blocked: their picture and guesses are hidden, for you only; paused: look but don't add", async () => {
  const [a, b, c] = await makeGroup(["Ana", "Ben", "Cy"]); const id = (await act(a, "puzzle-add", { pictures: [pic("Where?", "Rome")] })).d.current.id;
  await act(b, "block", { who: a.mid, blocked: true });
  expect((await puz(b)).current).toEqual({ hidden: true, unlocked: 0, revealed: false }); expect((await image(b, id)).status).toBe(404); expect((await image(c, id)).status).toBe(200);
  await act(c, "block", { who: b.mid, blocked: true }); await act(b, "puzzle-guess", { id, text: "Oslo" }); expect((await puz(c)).current.guesses).toEqual([]);
  process.env.VICINI_DUE_GROUPS = a.id;
  try { expect((await act(c, "puzzle", undefined, "GET")).status).toBe(200); expect((await act(c, "puzzle-guess", { id, text: "Rome" })).status).toBe(402); expect((await act(a, "puzzle-add", { pictures: [pic("a", "b")] })).status).toBe(402); }
  finally { delete process.env.VICINI_DUE_GROUPS; }
});
