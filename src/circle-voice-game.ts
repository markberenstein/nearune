// Voice of the day: a guessing game in Thruple groups (Mark, Dec 15).
//
// Once all three have recorded their voice and agreed to play, one of the three
// voices reads the day's question every day, in a language none of them reads.
// The other two guess whose voice it is. The answer shows when both have
// guessed, or with the next day's voice. A right guess adds points to Friend
// Group Trivia.
//
// Pure rules here (no storage, no network). Before the answer shows, a guesser
// must never be able to work out whose voice it is from what we send: not even
// who we're still waiting for, because that would be everyone but the voice.
import { POINTS, addPoints, randInt, type Game } from "./circle-game";

export type VoiceRound = { day: string; mid: string; lang: string; guesses: Record<string, string>; done?: boolean };
export type VoiceGame = {
  round?: VoiceRound;
  last?: { mid: string; guesses: Record<string, string> };
  turns: Record<string, number>; // how often each voice has read
  bank: Record<string, number>;  // points waiting for a trivia show they can count in
};
type G = { groupType: string; order: string[]; members: Record<string, { lang?: string; voice?: { gameAt?: string } }>; answers: Record<string, Record<string, unknown>>; game?: Game; voiceGame?: VoiceGame };

// Languages ElevenLabs reads well.
const MYSTERY = ["it", "fr", "de", "es", "pt", "nl", "pl", "sv", "tr", "el", "ja", "ko", "hi"];

/** `sample`: a reviewers' demo group's own members, who always play. */
export const inVoiceGame = (g: G, mid: string, sample: string[] = []) => !!g.members[mid]?.voice?.gameAt || sample.includes(mid);
const ready = (g: G, sample: string[]) => g.groupType === "thruple" && g.order.length === 3 && g.order.every((m) => inVoiceGame(g, m, sample));

function deal(g: G, day: string, sample: string[]) {
  const v = g.voiceGame!, count = (m: string) => v.turns[m] || 0;
  // A reviewer should get to guess, so a demo group uses a sample voice.
  const from = sample.length ? g.order.filter((m) => sample.includes(m)) : g.order;
  // Even over time, but never certain: strict turns would give the third day away.
  const least = Math.min(...from.map(count)), can = from.filter((m) => count(m) <= least + 1);
  const mid = can[randInt(can.length)];
  const read = g.order.map((m) => g.members[m].lang || "en"), langs = MYSTERY.filter((l) => !read.includes(l) && l !== v.round?.lang);
  v.turns[mid] = count(mid) + 1;
  v.round = { day, mid, lang: langs[randInt(langs.length)], guesses: {} };
}
function settle(g: G) {
  const v = g.voiceGame!, r = v.round!;
  if (r.done) return;
  r.done = true;
  for (const [m, who] of Object.entries(r.guesses)) if (who === r.mid) v.bank[m] = (v.bank[m] || 0) + POINTS;
}

/** Starts, ends and moves on the day's voice. Returns true if it changed anything. */
export function ensureVoiceDay(g: G, day: string, sample: string[] = []): boolean {
  if (!ready(g, sample)) {
    if (!g.voiceGame?.round && !g.voiceGame?.last) return false;
    delete g.voiceGame!.round; delete g.voiceGame!.last; // someone stopped, so the day's voice is off
    return true;
  }
  let changed = false;
  const v = (g.voiceGame ||= { turns: {}, bank: {} });
  if (v.round?.day !== day) {
    if (v.round) { settle(g); v.last = { mid: v.round.mid, guesses: v.round.guesses }; }
    deal(g, day, sample);
    changed = true;
  }
  const r = v.round!;
  for (const m of sample) if (m !== r.mid && g.order.includes(m) && !r.guesses[m]) { const o = g.order.filter((x) => x !== m); guess(g, m, day, o[randInt(o.length)]); changed = true; }
  if (Object.keys(v.bank).length && addPoints(g, v.bank)) { v.bank = {}; changed = true; }
  return changed;
}

/** One guess each, and it can't be changed. */
export function guess(g: G, mid: string, day: string, who: string): boolean {
  const r = g.voiceGame?.round;
  if (!r || r.day !== day || r.done || mid === r.mid || r.guesses[mid] || who === mid || !g.order.includes(mid) || !g.order.includes(who)) return false;
  r.guesses[mid] = who;
  if (g.order.every((m) => m === r.mid || !!r.guesses[m])) settle(g);
  return true;
}

/** What one person may see. `hidden`: they blocked one of the others, or the group is paused. */
export function voiceGameView(g: G, me: string, sample: string[], hidden: boolean) {
  if (hidden || g.groupType !== "thruple" || g.order.length !== 3) return null;
  const on = ready(g, sample), r = on ? g.voiceGame?.round : undefined, last = on ? g.voiceGame?.last : undefined;
  const you = r?.mid === me;
  return {
    joined: inVoiceGame(g, me, sample), count: g.order.filter((m) => inVoiceGame(g, m, sample)).length,
    round: r ? {
      day: r.day, you, mine: r.guesses[me] || null,
      waiting: you && !r.done ? g.order.filter((m) => m !== me && !r.guesses[m]) : null, // only the voice may know this
      reveal: r.done ? { mid: r.mid, guesses: r.guesses } : null,
    } : null,
    last: last || null,
  };
}
