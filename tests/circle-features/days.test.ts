import { expect, test } from "bun:test";
import { daysView, markDay, piecesSince, shiftDay, streakAt } from "../../src/circle-days";

const day = (n: number) => shiftDay("2026-03-05", n); // crosses the US clock change
const group = (): any => ({ order: ["a", "b"], members: { a: { joinedAt: "2026-01-01T00:00:00Z" }, b: { joinedAt: "2026-01-01T00:00:00Z" } }, answers: {} });
const full = (g: any, key: string) => { g.answers[key] = Object.fromEntries(g.order.map((m: string) => [m, { text: "x" }])); };

test("streaks: in a row only, alive until today is over", () => {
  const g = group(); for (const n of [0, 1, 2, 4, 5]) { full(g, day(n)); expect(markDay(g, day(n))).toBe(true); expect(markDay(g, day(n))).toBe(false); }
  expect(streakAt(g.days, day(2))).toBe(3); expect(streakAt(g.days, day(3))).toBe(0); expect(streakAt(g.days, day(5))).toBe(2);
  expect(daysView(g, day(6))).toEqual({ complete: false, streak: 2, total: 5 }); expect(daysView(g, day(7)).streak).toBe(0);
});
test("pieces: 1 a day, 2 from day 5 in a row, 3 from day 10", () => {
  const g = group(); for (let n = 0; n < 12; n++) { full(g, day(n)); markDay(g, day(n)); }
  expect(piecesSince(g, day(0))).toBe(4 + 10 + 9); expect(piecesSince(g, day(11))).toBe(3); expect(piecesSince(g, day(12))).toBe(0);
});
test("older groups: past days count for whoever was in by then", () => {
  const g = group(); full(g, day(0)); full(g, day(1)); g.answers[day(2)] = { a: { text: "x" } };
  g.order.push("c"); g.members.c = { joinedAt: day(2) + "T10:00:00Z" };
  markDay(g, day(3)); expect(g.days).toEqual([day(0), day(1)]);
});
test("complete days outlive the 60 days of answers", () => {
  const g = group(); for (let n = 0; n < 90; n++) { full(g, day(n)); markDay(g, day(n)); delete g.answers[day(n - 60)]; }
  expect(daysView(g, day(89))).toEqual({ complete: true, streak: 90, total: 90 });
});
