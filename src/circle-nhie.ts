// Vicini: Never Have I Ever for a group. One line at a time; you see who has
// and who hasn't once you've answered. Lines come from Nearune's own lists
// (nhie.ts), minus the ones that say "you": with three or more people nobody
// knows who that is.
import { nhiePool } from "./nhie";
import { localizeOwn } from "./circle-lang";
import { changeGroup, dayOf, demoMembers, groupPaused, readGroup, type Group, type Member } from "./circle";
import { isBlocked } from "./circle-media";
import { HttpErr, get, notPaused, ok, post, readBody, type Ctx, type Result } from "./circle-http";

type Vote = "never" | "have";
type Round = { round: number; text: string; votes: Record<string, Vote> };
export type Nhie = Round & { day: string; recent: string[]; history: Round[] };

const KEEP = 30, SHOWN = 10;
const toOne = /\b(you|your|yours|yourself|you're|you'd|you've|you'll)\b/i;
export function linesFor(type: Group["groupType"]): string[] {
  return nhiePool(type === "family" ? "family" : type === "friends" ? "friend" : undefined).filter((x) => !toOne.test(x));
}
export function deal(g: Group, day: string) {
  const old = g.nhie, pool = linesFor(g.groupType);
  const recent = old ? [...old.recent, old.text].slice(-KEEP) : [];
  const fresh = pool.filter((x) => !recent.includes(x)), from = fresh.length ? fresh : pool;
  const history = old ? [...old.history, ...(Object.keys(old.votes).length ? [{ round: old.round, text: old.text, votes: old.votes }] : [])].slice(-KEEP) : [];
  g.nhie = { round: (old?.round || 0) + 1, text: from[Math.floor(Math.random() * from.length)], votes: {}, day, recent, history };
}
/** On to the next line once everyone has answered; or the day after, so one person away never stops the game. */
export function canDeal(g: Group, day: string): boolean {
  const n = g.nhie;
  // In a demo group an earlier reviewer may never answer.
  if (n && demoMembers(g).length) return true;
  return !n || (g.order.length > 0 && g.order.every((m) => n.votes[m])) || (n.day < day && Object.keys(n.votes).length > 0);
}
export function forgetNhie(g: Group, mid: string) {
  if (g.nhie) for (const r of [g.nhie, ...g.nhie.history]) delete r.votes[mid];
}

async function view(g: Group, me: Member) {
  const n = g.nhie!, lang = me.lang || "en", day = dayOf(g);
  const past = n.history.filter((r) => r.votes[me.id]).slice(-SHOWN).reverse();
  const words = await localizeOwn(lang, [n.text, ...past.map((r) => r.text)]);
  const split = (r: Round) => {
    const who = (v: Vote) => g.order.filter((m) => r.votes[m] === v && !isBlocked(me, m));
    return { have: who("have"), never: who("never") };
  };
  const mine = n.votes[me.id] || null;
  // The group tally: how many times each person has, over the lines you can see.
  const seen = [...n.history.filter((r) => r.votes[me.id]), ...(mine ? [n] : [])];
  return {
    lang, pending: words.pending, round: n.round, text: words.lines[0], textEn: n.text, mine,
    answered: g.order.filter((m) => n.votes[m]).length, count: g.order.length,
    waitingFor: mine ? g.order.filter((m) => !n.votes[m] && !isBlocked(me, m)) : null,
    tally: mine ? split(n) : null, canNext: !!mine && canDeal(g, day),
    scores: g.order.filter((m) => !isBlocked(me, m)).map((m) => ({ mid: m, have: seen.filter((r) => r.votes[m] === "have").length, of: seen.filter((r) => r.votes[m]).length })),
    history: past.map((r, i) => ({ round: r.round, text: words.lines[i + 1], mine: r.votes[me.id], ...split(r) })),
  };
}

export const NHIE_ACTIONS = "nhie|nhie-vote|nhie-next";

export async function nhieAction(c: Ctx): Promise<Result> {
  const reply = async () => {
    let g = (await readGroup(c.id))!;
    if (!g.nhie) { await changeGroup(c.id, (x) => { if (!x.nhie) deal(x, dayOf(x)); }); g = (await readGroup(c.id))!; }
    return ok(await view(g, g.members[c.me.id]));
  };
  if (get(c, "nhie")) return reply();
  // "round" guards against a phone answering a line that has already moved on.
  if (post(c, "nhie-vote")) {
    notPaused(c);
    const b = await readBody(c.req);
    if (b.choice !== "never" && b.choice !== "have") throw new HttpErr(400, "Try that again.");
    await c.change((g, me) => {
      const n = g.nhie;
      if (!n || n.round !== b.round) return;
      // Once you've seen the others' answers, yours stays.
      if (!n.votes[me.id]) n.votes[me.id] = b.choice;
    });
    return reply();
  }
  if (post(c, "nhie-next")) {
    notPaused(c);
    const b = await readBody(c.req);
    await c.change((g, me) => { if (!groupPaused(g) && g.nhie?.round === b.round && g.nhie?.votes[me.id] && canDeal(g, dayOf(g))) deal(g, dayOf(g)); });
    return reply();
  }
  return null;
}
