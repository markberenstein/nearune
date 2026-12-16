// Vicini: which days count. A day is complete when everyone in the group (at
// least two people) has answered it, and once complete it stays complete, even
// if someone joins or leaves later. Answers are kept for 60 days, so complete
// days are remembered on their own: streaks and puzzle pieces count on them.
import { piecesForStreakLength } from "./util";

type DayGroup = { order: string[]; members: Record<string, { joinedAt: string }>; answers: Record<string, Record<string, unknown>>; days?: string[] };

export const shiftDay = (key: string, n: number) => new Date(Date.parse(key + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);

export function allAnswered(g: DayGroup, key: string, who = g.order): boolean {
  return who.length >= 2 && who.every((m) => !!g.answers[key]?.[m]);
}
/** Remembers the day if it's complete. Returns true the moment it becomes so. */
export function markDay(g: DayGroup, key: string): boolean {
  if (!g.days) {
    // Groups from before this existed: their past days, judged by who was in by then.
    g.days = Object.keys(g.answers).filter((d) => d < key && allAnswered(g, d, g.order.filter((m) => g.members[m].joinedAt.slice(0, 10) <= d))).sort();
  }
  if (g.days.includes(key) || !allAnswered(g, key)) return false;
  g.days = [...g.days, key].sort().slice(-400);
  return true;
}
/** Days in a row up to and including this one; 0 if it wasn't complete. */
export function streakAt(days: string[], key: string): number {
  let n = 0;
  for (let d = key; days.includes(d); d = shiftDay(d, -1)) n++;
  return n;
}
// Whose turn it is to show the group their day. It moves on one person every
// day, whether or not they shared anything. Only a starting point is saved;
// settle() moves that point to today before anyone joins or leaves, so nobody
// is skipped or asked twice because the group changed.
export type Turn = { day: string; mid: string };
type TurnGroup = { order: string[]; turn?: Turn };
export function turnOf(g: TurnGroup, day: string): { today: string; next: string } | null {
  const n = g.order.length;
  if (n < 2) return null;
  const from = g.turn && g.order.includes(g.turn.mid) ? g.turn : { day, mid: g.order[0] };
  const passed = Math.max(0, Math.round((Date.parse(day) - Date.parse(from.day)) / 86400000));
  const i = (g.order.indexOf(from.mid) + passed) % n;
  return { today: g.order[i], next: g.order[(i + 1) % n] };
}
export function settleTurn(g: TurnGroup, day: string) {
  g.turn = { day, mid: turnOf(g, day)?.today || g.order[0] };
}
/** Call before taking someone out: on their own day, the next person steps in. */
export function leaveTurn(g: TurnGroup, mid: string, day: string) {
  settleTurn(g, day);
  if (g.turn!.mid === mid) g.turn!.mid = turnOf(g, day)?.next || "";
}

export function daysView(g: DayGroup, key: string) {
  const days = g.days || [], complete = days.includes(key);
  // Today still open: the streak up to yesterday is alive.
  return { complete, streak: streakAt(days, complete ? key : shiftDay(key, -1)), total: days.length };
}
/** Puzzle pieces earned since a day: 1 a day, 2 from day 5 of a streak, 3 from day 10, as in Nearune. */
export function piecesSince(g: DayGroup, start: string): number {
  const days = g.days || [];
  return days.filter((d) => d >= start).reduce((n, d) => n + piecesForStreakLength(streakAt(days, d)), 0);
}
