// Vicini puzzle: anyone adds pictures, pieces open on days everyone answered,
// and everyone but the person who added the picture guesses what it is, once a
// day each. Rules and guess check are Nearune's (util.ts, ai.ts, server.ts).
import { PUZZLE_TOTAL, guessMatches } from "./util";
import { aiGuessMatches, moderateContentDetail } from "./ai";
import { rateLimit } from "./rate-limit";
import { piecesSince } from "./circle-days";
import { localizeSaid } from "./circle-lang";
import { dayOf, readGroup, type Group, type Member } from "./circle";
import { dropFile, isBlocked, jpegFrom, mustBeOk, putFile, sendFile } from "./circle-media";
import { demoPicture } from "./circle-demo";
import { HttpErr, get, notPaused, ok, post, readBody, type Ctx, type Result } from "./circle-http";

type Picture = { id: string; by: string; question: string; answer: string; demo?: number };
type Guess = { mid: string; text: string; day: string; correct: boolean };
type Current = Picture & { start: string; bonus: number; solvedBy?: string; guesses: Guess[] };
export type Puzzle = { current?: Current; queue: Picture[]; solved: number };

const MAX_AT_ONCE = 10, MAX_WAITING = 30, HOUR = 3600000;
const fileName = (id: string) => "puzzle-" + id + ".jpg";

export function unlocked(g: Group): number {
  const c = g.puzzle?.current;
  if (!c) return 0;
  return c.solvedBy ? PUZZLE_TOTAL : Math.min(PUZZLE_TOTAL, piecesSince(g, c.start) + c.bonus);
}
const revealed = (g: Group) => !!g.puzzle?.current && unlocked(g) >= PUZZLE_TOTAL;

/** The next picture comes up. A right guess gives it one piece to start with. */
export function advance(g: Group, day: string) {
  const p = g.puzzle!, next = p.queue.shift(), bonus = p.current?.solvedBy ? 1 : 0;
  if (next) p.current = { ...next, start: day, bonus, guesses: [] }; else delete p.current;
}
export function addPictures(g: Group, pics: Picture[], day: string) {
  g.puzzle ||= { queue: [], solved: 0 };
  g.puzzle.queue.push(...pics);
  if (!g.puzzle.current) advance(g, day);
}
/** Someone left: their pictures and guesses go. Returns the files to delete. */
export function forgetPuzzle(g: Group, mid: string): string[] {
  const p = g.puzzle;
  if (!p) return [];
  const gone = [...p.queue, ...(p.current ? [p.current] : [])].filter((x) => x.by === mid).map((x) => fileName(x.id));
  p.queue = p.queue.filter((x) => x.by !== mid);
  if (p.current) {
    p.current.guesses = p.current.guesses.filter((x) => x.mid !== mid);
    if (p.current.by === mid) { delete p.current.solvedBy; advance(g, dayOf(g)); }
    else if (p.current.solvedBy === mid) p.current.solvedBy = "gone"; // still solved
  }
  return gone;
}

async function view(g: Group, me: Member) {
  const p = g.puzzle, c = p?.current, lang = me.lang || "en", day = dayOf(g);
  const mineWaiting = (p?.queue || []).filter((x) => x.by === me.id).map(({ id, question, answer }) => ({ id, question, answer }));
  const base = { total: PUZZLE_TOTAL, solvedCount: p?.solved || 0, waiting: p?.queue.length || 0, mineWaiting, current: null as any, pending: false, lang };
  if (!c) return base;
  const open = revealed(g), hidden = isBlocked(me, c.by), mine = c.by === me.id;
  if (hidden) return { ...base, current: { hidden: true, unlocked: unlocked(g), revealed: open } };
  const guesses = c.guesses.filter((x) => !isBlocked(me, x.mid));
  const showAnswer = open || mine;
  const said = await localizeSaid(lang, [{ mid: c.by, text: c.question }, { mid: c.by, text: showAnswer ? c.answer : "" }], (m) => g.members[m]?.lang || "en", me.id);
  const guessedToday = c.guesses.some((x) => x.mid === me.id && x.day === day);
  return {
    ...base, pending: said.pending,
    current: {
      hidden: false, id: c.id, by: c.by, mine, question: c.question, questionTr: said.trs[0],
      unlocked: unlocked(g), revealed: open, solvedBy: c.solvedBy && g.members[c.solvedBy] && !isBlocked(me, c.solvedBy) ? c.solvedBy : null, solved: !!c.solvedBy,
      answer: showAnswer ? c.answer : null, answerTr: showAnswer ? said.trs[1] : null,
      guesses: guesses.map((x) => ({ mid: x.mid, text: x.text, correct: x.correct, today: x.day === day })),
      guessedToday, canGuess: !mine && !open && !guessedToday,
    },
  };
}

export const PUZZLE_ACTIONS = "puzzle|puzzle-add|puzzle-guess|puzzle-next|puzzle-delete|puzzle-image";

export async function puzzleAction(c: Ctx): Promise<Result> {
  const reply = async () => { const g = (await readGroup(c.id))!; return ok(await view(g, g.members[c.me.id])); };
  if (get(c, "puzzle")) return reply();

  if (get(c, "puzzle-image")) {
    const id = c.url.searchParams.get("id") || "", p = c.g.puzzle;
    // The one on show, or your own still waiting.
    const pic = p?.current?.id === id ? p.current : p?.queue.find((x) => x.id === id && x.by === c.me.id);
    if (!pic || isBlocked(c.me, pic.by)) throw new HttpErr(404, "Not found");
    return pic.demo !== undefined ? demoPicture("puzzle", pic.demo) : sendFile(c.req, c.id, fileName(pic.id), "image/jpeg");
  }

  if (post(c, "puzzle-add")) {
    notPaused(c);
    if (!rateLimit("circle-puzzle:" + c.id, 12, HOUR)) throw new HttpErr(429, "That's a lot of sharing at once. Try again in an hour.");
    const items = (await readBody(c.req)).pictures;
    if (!Array.isArray(items) || !items.length || items.length > MAX_AT_ONCE) throw new HttpErr(400, "Add up to 10 pictures at a time.");
    if ((c.g.puzzle?.queue.length || 0) + items.length > MAX_WAITING) throw new HttpErr(409, "Plenty of pictures are waiting already. Add more after a few are solved.");
    const pics = items.map((x: any) => {
      const question = typeof x?.question === "string" ? x.question.trim().slice(0, 200) : "", answer = typeof x?.answer === "string" ? x.answer.trim().slice(0, 200) : "";
      if (!question || !answer) throw new HttpErr(400, "Every picture needs a question and its answer.");
      return { id: crypto.randomUUID() as string, by: c.me.id, question, answer, bytes: jpegFrom(x.dataUrl) };
    });
    for (const d of await Promise.all(pics.map((p) => moderateContentDetail({ image: p.bytes, text: p.question + " " + p.answer })))) await mustBeOk(c, "puzzle", d);
    try {
      for (const p of pics) await putFile(c.id, fileName(p.id), p.bytes, "image/jpeg");
      await c.change((g) => addPictures(g, pics.map(({ bytes, ...p }) => p), dayOf(g)));
    } catch (e) {
      for (const p of pics) await dropFile(c.id, fileName(p.id)).catch(() => {});
      throw e;
    }
    console.log("[circle] puzzle pictures added id=" + c.id + " n=" + pics.length);
    return reply();
  }

  if (post(c, "puzzle-guess")) {
    notPaused(c);
    const b = await readBody(c.req), text = typeof b.text === "string" ? b.text.trim().slice(0, 120) : "", cur = c.g.puzzle?.current;
    if (!text) throw new HttpErr(400, "Write your guess first.");
    if (!cur || cur.id !== b.id) throw new HttpErr(409, "The picture changed. Take another look.");
    if (cur.by === c.me.id) throw new HttpErr(403, "You added this one, so the others guess.");
    if (cur.guesses.some((x) => x.mid === c.me.id && x.day === dayOf(c.g))) throw new HttpErr(409, "One guess a day. Try again tomorrow.");
    // The generous check is a network call, so it happens before the change.
    const correct = guessMatches(text, cur.answer) || (await aiGuessMatches(text, cur.answer)) === true;
    await c.change((g, me) => {
      const now = g.puzzle?.current, day = dayOf(g);
      if (now?.id !== b.id || !now || revealed(g) || now.guesses.some((x) => x.mid === me.id && x.day === day)) return;
      now.guesses = [...now.guesses, { mid: me.id, text, day, correct }].slice(-100);
      if (correct) { now.solvedBy = me.id; g.puzzle!.solved++; }
    });
    return reply();
  }

  // After the picture is revealed, anyone brings up the next one.
  if (post(c, "puzzle-next")) {
    notPaused(c);
    const id = (await readBody(c.req)).id;
    const old = await c.change((g) => {
      const cur = g.puzzle?.current;
      if (!cur || cur.id !== id || !revealed(g)) return "";
      advance(g, dayOf(g));
      return cur.id;
    });
    if (old) await dropFile(c.id, fileName(old)).catch(() => {});
    return reply();
  }

  if (post(c, "puzzle-delete")) {
    const id = (await readBody(c.req)).id;
    const old = await c.change((g, me) => {
      const p = g.puzzle;
      if (p?.current?.id === id && p?.current?.by === me.id) { delete p.current.solvedBy; advance(g, dayOf(g)); return id; }
      const i = p ? p.queue.findIndex((x) => x.id === id && x.by === me.id) : -1;
      if (i < 0) throw new HttpErr(404, "That picture isn't there any more.");
      p!.queue.splice(i, 1);
      return id;
    });
    await dropFile(c.id, fileName(old)).catch(() => {});
    return reply();
  }
  return null;
}
