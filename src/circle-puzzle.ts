// Vicini puzzle. Each round the app picks, at random, the member who loads the
// picture: never whoever loaded the last one, and nobody volunteers (Mark, Dec
// 15). Pieces open on days everyone answered, and everyone else guesses what it
// is, once a day each. Pieces and guess check are Nearune's (util.ts, ai.ts).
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
/** `loader`: whose turn it is to load the picture; `asked` when they're the one who started the round, so they're here now. `last`: who loaded the one before. */
export type Puzzle = { current?: Current; loader?: { mid: string; at: string; asked?: true }; last?: string; bonus?: number; solved: number };

const HOUR = 3600000;
/** Someone who hasn't loaded a picture by then loses the turn, so the puzzle never gets stuck. */
export const LOAD_WAIT = 3 * 24 * HOUR;
const fileName = (id: string) => "puzzle-" + id + ".jpg";

export function unlocked(g: Group): number {
  const c = g.puzzle?.current;
  if (!c) return 0;
  return c.solvedBy ? PUZZLE_TOTAL : Math.min(PUZZLE_TOTAL, piecesSince(g, c.start) + c.bonus);
}
const revealed = (g: Group) => !!g.puzzle?.current && unlocked(g) >= PUZZLE_TOTAL;

/** Anyone but whoever loaded the last picture. */
export function pickFrom(g: Group, among: string[], alsoNot?: string): string | null {
  const can = among.filter((m) => g.members[m] && m !== g.puzzle?.last), others = can.filter((m) => m !== alsoNot);
  const list = others.length ? others : can;
  return list.length ? list[crypto.getRandomValues(new Uint32Array(1))[0] % list.length] : null;
}
/** Between pictures it's always someone's turn to load one. Returns true if that changed. */
export function ensureLoader(g: Group, now = Date.now()): boolean {
  const p = g.puzzle, l = p?.loader;
  if (p?.current || g.order.length < 2) { if (l) delete p!.loader; return !!l; }
  if (l && g.members[l.mid] && now - Date.parse(l.at) < LOAD_WAIT) return false;
  const mid = pickFrom(g, g.order, l?.mid);
  if (!mid) return false;
  (g.puzzle ||= { solved: 0 }).loader = { mid, at: new Date(now).toISOString() };
  return true;
}
/** The round is over: someone else loads the next one. A right guess gives it one piece to start with. */
export function endRound(g: Group, by?: string) {
  const p = g.puzzle!;
  if (p.current) { p.last = p.current.by; if (p.current.solvedBy) p.bonus = 1; else delete p.bonus; }
  delete p.current; delete p.loader;
  ensureLoader(g);
  const next = g.puzzle!.loader;
  if (next && next.mid === by) next.asked = true;
}
export function startRound(g: Group, pic: Picture, day: string, bonus = 0) {
  const p = (g.puzzle ||= { solved: 0 });
  p.current = { ...pic, start: day, bonus: bonus + (p.bonus || 0), guesses: [] };
  delete p.loader; delete p.bonus;
}
/** Someone left: their pictures and guesses go. Returns the files to delete. */
export function forgetPuzzle(g: Group, mid: string): string[] {
  const p = g.puzzle;
  if (!p) return [];
  const gone = p.current?.by === mid ? [fileName(p.current.id)] : [];
  if (p.current) {
    p.current.guesses = p.current.guesses.filter((x) => x.mid !== mid);
    if (p.current.by === mid) { delete p.current.solvedBy; endRound(g); }
    else if (p.current.solvedBy === mid) p.current.solvedBy = "gone"; // still solved
  }
  if (p.last === mid) delete p.last;
  ensureLoader(g);
  return gone;
}

async function view(g: Group, me: Member) {
  const p = g.puzzle, c = p?.current, lang = me.lang || "en", day = dayOf(g);
  const l = c ? undefined : p?.loader;
  // Someone you blocked is "someone": mid is null.
  const loader = l && g.members[l.mid] ? { mid: isBlocked(me, l.mid) ? null : l.mid, mine: l.mid === me.id } : null;
  const base = { total: PUZZLE_TOTAL, solvedCount: p?.solved || 0, loader, current: null as any, pending: false, lang };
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
  if (get(c, "puzzle")) {
    if (!c.paused && ensureLoader(structuredClone(c.g))) await c.change((g) => { ensureLoader(g); });
    return reply();
  }

  if (get(c, "puzzle-image")) {
    const id = c.url.searchParams.get("id") || "", p = c.g.puzzle;
    const pic = p?.current?.id === id ? p.current : null;
    if (!pic || isBlocked(c.me, pic.by)) throw new HttpErr(404, "Not found");
    return pic.demo !== undefined ? demoPicture("puzzle", pic.demo) : sendFile(c.req, c.id, fileName(pic.id), "image/jpeg");
  }

  if (post(c, "puzzle-add")) {
    notPaused(c);
    if (!rateLimit("circle-puzzle:" + c.id, 12, HOUR)) throw new HttpErr(429, "That's a lot of sharing at once. Try again in an hour.");
    // Only the member the app picked, one picture a round.
    const myTurn = (g: Group) => {
      if (g.puzzle?.current) throw new HttpErr(409, "There's already a picture to guess.");
      ensureLoader(g);
      if (g.puzzle?.loader?.mid !== c.me.id) throw new HttpErr(403, "It's someone else's turn to load the picture.");
    };
    myTurn(structuredClone(c.g));
    const x = (await readBody(c.req)).picture;
    const question = typeof x?.question === "string" ? x.question.trim().slice(0, 200) : "", answer = typeof x?.answer === "string" ? x.answer.trim().slice(0, 200) : "";
    if (!question || !answer) throw new HttpErr(400, "The picture needs a question and its answer.");
    const pic = { id: crypto.randomUUID() as string, by: c.me.id, question, answer }, bytes = jpegFrom(x.dataUrl);
    await mustBeOk(c, "puzzle", await moderateContentDetail({ image: bytes, text: question + " " + answer }));
    try {
      await putFile(c.id, fileName(pic.id), bytes, "image/jpeg");
      await c.change((g) => { myTurn(g); startRound(g, pic, dayOf(g)); });
    } catch (e) {
      await dropFile(c.id, fileName(pic.id)).catch(() => {});
      throw e;
    }
    console.log("[circle] puzzle picture loaded id=" + c.id);
    return reply();
  }

  if (post(c, "puzzle-guess")) {
    notPaused(c);
    const b = await readBody(c.req), text = typeof b.text === "string" ? b.text.trim().slice(0, 120) : "", cur = c.g.puzzle?.current;
    if (!text) throw new HttpErr(400, "Write your guess first.");
    if (!cur || cur.id !== b.id) throw new HttpErr(409, "The picture changed. Take another look.");
    if (cur.by === c.me.id) throw new HttpErr(403, "You loaded this one, so the others guess.");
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

  // After the picture is revealed, anyone starts the next round.
  if (post(c, "puzzle-next")) {
    notPaused(c);
    const id = (await readBody(c.req)).id;
    const old = await c.change((g) => {
      const cur = g.puzzle?.current;
      if (!cur || cur.id !== id || !revealed(g)) return "";
      endRound(g, c.me.id);
      return cur.id;
    });
    if (old) await dropFile(c.id, fileName(old)).catch(() => {});
    return reply();
  }

  if (post(c, "puzzle-delete")) {
    const id = (await readBody(c.req)).id;
    const old = await c.change((g, me) => {
      const p = g.puzzle;
      if (p?.current?.id !== id || p?.current?.by !== me.id) throw new HttpErr(404, "That picture isn't there any more.");
      // Still their round: they load another one.
      if (p.current.bonus) p.bonus = p.current.bonus;
      delete p.current;
      p.loader = { mid: me.id, at: new Date().toISOString(), asked: true };
      return id;
    });
    await dropFile(c.id, fileName(old)).catch(() => {});
    return reply();
  }
  return null;
}
