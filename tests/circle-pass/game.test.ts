import { expect, test } from "bun:test";
import { QUESTIONS, curtainOpen, ensureRound, gameView, nextRound, play, roundDone, validPicks } from "../../src/circle-game";
const mk = (type = "thruple", n = 3): any => { const order = ["a", "b", "c", "d"].slice(0, n); return { groupType: type, order, answers: { "2026-12-15": Object.fromEntries(order.map((m) => [m, { text: "x" }])) } }; };
test("questions are well formed", () => {
  expect(new Set(QUESTIONS.map((q) => q[0])).size).toBe(QUESTIONS.length);
  for (const [you, them, c] of QUESTIONS) { expect(you).not.toContain("{star}"); expect(them).toContain("{star}"); expect(new Set(c).size).toBe(4); }
});
test("curtain: only three people in a Thruple, after all three answered once", () => {
  expect(curtainOpen(mk())).toBe(true); expect(curtainOpen(mk("friends"))).toBe(false); expect(curtainOpen(mk("thruple", 2))).toBe(false);
  const g = mk(); delete g.answers["2026-12-15"].c; expect(curtainOpen(g)).toBe(false); expect(gameView(g, "a")).toEqual({ open: false });
  expect(gameView(mk("family"), "a")).toBeNull();
});
test("picks stay secret until all three are in, and can't change", () => {
  const g = mk(); ensureRound(g); const n = g.game.round.n;
  expect(play(g, "a", n, [0, 0, 0, 0, 0])).toBe(true); expect(play(g, "a", n, [1, 1, 1, 1, 1])).toBe(false); expect(play(g, "b", n + 1, [0, 0, 0, 0, 0])).toBe(false);
  const v: any = gameView(g, "b"); expect(v.reveal).toBeNull(); expect(v.mine).toBeNull(); expect(v.played).toEqual(["a"]); expect(JSON.stringify(v)).not.toContain("picks");
  expect(nextRound(g, n)).toBe(false);
});
test("every show: each is the star once, points add up, a winner, then a new show with fresh questions", () => {
  for (let t = 0; t < 200; t++) {
    const g = mk(); ensureRound(g); const stars: string[] = [], seen: number[] = [];
    for (let i = 0; i < 3; i++) {
      const r = g.game.round; stars.push(r.star); seen.push(...r.qs);
      for (const m of g.order) play(g, m, r.n, m === "c" && r.star !== "c" ? [0, 1, 2, 3, 0] : m === r.star ? [0, 1, 2, 3, 0] : [1, 2, 3, 0, 1]);
      expect(roundDone(g)).toBe(true); expect((gameView(g, "a") as any).part).toBe(i + 1);
      if (i < 2) { expect((gameView(g, "a") as any).winners).toBeNull(); expect(nextRound(g, r.n)).toBe(true); expect(nextRound(g, r.n)).toBe(false); }
    }
    expect(new Set(stars).size).toBe(3); expect(new Set(seen).size).toBe(15);
    const v: any = gameView(g, "a"); expect(v.winners).toEqual(["c"]); expect(g.game.totals.c).toBe(1200);
    nextRound(g, g.game.round.n); expect(g.game.totals).toEqual({}); expect((gameView(g, "a") as any).part).toBe(1);
  }
});
test("someone leaves: closed; a new third starts a fresh show", () => {
  const g = mk(); ensureRound(g); play(g, "a", 1, [0, 0, 0, 0, 0]); play(g, "b", 1, [0, 0, 0, 0, 0]); play(g, "c", 1, [0, 0, 0, 0, 0]);
  g.order = ["a", "b"]; expect(gameView(g, "a")).toEqual({ open: false });
  g.order = ["a", "b", "e"]; ensureRound(g); const v: any = gameView(g, "e"); expect(v.open).toBe(true); expect(v.played.length === 0 || !v.reveal).toBe(true); expect(g.order).toContain(v.star);
});
test("bad picks", () => { for (const p of [null, [1], [0, 1, 2, 3, 4], ["0", 0, 0, 0, 0], [0.5, 0, 0, 0, 0]]) expect(validPicks(p)).toBe(false); });
