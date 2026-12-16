// bun test tests/circle-pass
import { expect, test, beforeEach } from "bun:test";
import { activeHold, addMonth, applyPayment, backupOpensAt, canPay, coveredUntil, customerId, dropHold, eligible, forgetCount, holdPending, isPaused, lastPayment, paidMonths, parseCustomer, refundPayment, spin, startCount, takeHold } from "../../src/circle-billing";

const DAY = 86400000, T0 = Date.parse("2026-12-15T09:00:00Z");
const group = (n: number): any => ({ id: "abcdefghij", createdAt: new Date(T0).toISOString(), order: Array.from({ length: n }, (_, i) => "member0" + i) });
let t = 0;
const pay = (g: any, mid: string, now: number) => applyPayment(g, { txn: "t" + ++t, mid, name: mid }, now);
beforeEach(() => { process.env.VICINI_BILLING = "on"; process.env.VICINI_REVENUECAT_SECRET = "x"; delete process.env.VICINI_DUE_GROUPS; });

test("30 days free, then paused", () => {
  const g = group(3);
  expect(isPaused(g, T0 + 30 * DAY - 1)).toBe(false);
  expect(isPaused(g, T0 + 30 * DAY)).toBe(true);
});
test("off, or on without the secret, never pauses", () => {
  const g = group(3);
  delete process.env.VICINI_REVENUECAT_SECRET;
  expect(isPaused(g, T0 + 400 * DAY)).toBe(false);
  process.env.VICINI_REVENUECAT_SECRET = "x"; process.env.VICINI_BILLING = "";
  expect(isPaused(g, T0 + 400 * DAY)).toBe(false);
});
test("calendar months", () => {
  expect(new Date(addMonth(Date.parse("2027-01-31T10:00:00Z"))).toISOString()).toBe("2027-02-28T10:00:00.000Z");
  expect(new Date(addMonth(Date.parse("2026-12-15T10:00:00Z"))).toISOString()).toBe("2027-01-15T10:00:00.000Z");
});
test("every size: each round, everyone pays exactly once", () => {
  for (let n = 1; n <= 6; n++) for (let run = 0; run < 200; run++) {
    const g = group(n);
    for (let round = 0; round < 3; round++) {
      const paid: string[] = [];
      for (let i = 0; i < n; i++) {
        const now = coveredUntil(g) + 3600000;
        const s = spin(g, now);
        expect(spin(g, now + 5)).toEqual(s);
        expect(canPay(g, s.mid, now)).toBe(true);
        pay(g, s.mid, now); paid.push(s.mid);
        expect(isPaused(g, now)).toBe(false);
      }
      expect(new Set(paid).size).toBe(n);
    }
  }
});
test("spin is even", () => {
  const hits: Record<string, number> = {};
  for (let i = 0; i < 60000; i++) { const s = spin(group(6), T0 + 31 * DAY); hits[s.mid] = (hits[s.mid] || 0) + 1; }
  for (const k in hits) expect(Math.abs(hits[k] - 10000)).toBeLessThan(500);
});
const join = (g: any, mid: string) => { startCount(g, mid); g.order.push(mid); };
const leave = (g: any, mid: string) => { g.order = g.order.filter((m: string) => m !== mid); forgetCount(g, mid); };
/** One month where the picked person pays. */
const month = (g: any) => { const now = coveredUntil(g) + 3600000, s = spin(g, now); pay(g, s.mid, now); return s.mid; };
const counts = (g: any) => g.order.map((m: string) => paidMonths(g, m));

test("groups of 2, 3, 4 and 6, two full rounds: everyone once a round, never twice in a row, every order possible", () => {
  for (const n of [2, 3, 4, 6]) {
    const firsts = new Set<string>();
    for (let run = 0; run < 3000; run++) {
      const g = group(n), seq: string[] = [];
      for (let i = 0; i < n * 2; i++) seq.push(month(g));
      expect(new Set(seq.slice(0, n)).size).toBe(n); expect(new Set(seq.slice(n)).size).toBe(n);
      for (let i = 1; i < seq.length; i++) expect(seq[i]).not.toBe(seq[i - 1]);
      expect(counts(g)).toEqual(Array(n).fill(2)); firsts.add(seq[0]);
    }
    expect(firsts.size).toBe(n);
  }
});
test("someone covers: the payer gets the month, the picked person stays in a real spin", () => {
  const got = new Set<string>();
  for (let run = 0; run < 400; run++) {
    const g = group(4), [a, b] = g.order, now = T0 + 30 * DAY, s = spin(g, now, () => 0);
    expect(s.mid).toBe(a);
    expect(canPay(g, b, backupOpensAt(s) - 1)).toBe(false); expect(canPay(g, b, backupOpensAt(s))).toBe(true);
    const at = backupOpensAt(s) + DAY; pay(g, b, at);
    expect(coveredUntil(g)).toBe(addMonth(at)); // paused days aren't charged
    expect(counts(g)).toEqual([0, 1, 0, 0]); expect(g.billing.payments[0].picked).toBe(a);
    expect(eligible(g)).toEqual([a, g.order[2], g.order[3]]);
    got.add(month(g));
  }
  expect(got.size).toBe(3); // the one who was picked, or either of the others
});
test("covering twice: they sit out until everyone has caught up", () => {
  const g = group(3), [a, b, c] = g.order;
  pay(g, a, coveredUntil(g)); spin(g, coveredUntil(g), () => 0); pay(g, a, coveredUntil(g) + 4 * DAY);
  expect(counts(g)).toEqual([2, 0, 0]);
  const next = [month(g), month(g), month(g), month(g)];
  expect([...next].sort()).toEqual([b, b, c, c]); expect(next[0]).not.toBe(next[1]); expect(next[1]).not.toBe(next[2]);
  expect(counts(g)).toEqual([2, 2, 2]);
});
test("a tie skips last month's payer, unless they're the only one with the fewest", () => {
  const g = group(3), [a, b, c] = g.order; for (const m of [b, c, a]) pay(g, m, coveredUntil(g));
  expect(eligible(g)).toEqual([b, c]);
  const h = group(2); pay(h, h.order[0], coveredUntil(h)); pay(h, h.order[0], coveredUntil(h)); pay(h, h.order[1], coveredUntil(h));
  expect(eligible(h)).toEqual([h.order[1]]); // 2 and 1: last month's payer is the only one
  expect(eligible(group(1)).length).toBe(1);
});
test("someone joins mid-round, or right after a full round: they start at the lowest count", () => {
  const g = group(3); const first = month(g); join(g, "new");
  expect(paidMonths(g, "new")).toBe(0); expect(eligible(g).length).toBe(3);
  const rest = [month(g), month(g), month(g)]; expect(new Set([first, ...rest]).size).toBe(4);
  for (let i = 0; i < 4; i++) month(g);
  expect(counts(g)).toEqual([2, 2, 2, 2]);
  join(g, "late"); expect(paidMonths(g, "late")).toBe(2); expect(eligible(g).length).toBe(4); // not singled out
  const round = Array.from({ length: 5 }, () => month(g)); expect(new Set(round).size).toBe(5);
});
test("someone leaves: out of the spin, and the rest go on evenly", () => {
  for (let run = 0; run < 200; run++) {
    const g = group(4); const paid = month(g); const gone = g.order.find((m: string) => m !== paid); leave(g, gone);
    expect(eligible(g)).not.toContain(gone); expect(new Set([paid, month(g), month(g)]).size).toBe(3); expect(counts(g)).toEqual([1, 1, 1]);
  }
});
test("refund of the running month: it ends, stops counting, and can't count again", () => {
  const g = group(3); const a = month(g), b = month(g), at = coveredUntil(g) - 10 * DAY, txn = g.billing.payments[1].txn;
  expect(refundPayment(g, (p) => p.txn === txn, at)).toBe(true); expect(refundPayment(g, (p) => p.txn === txn, at)).toBe(false);
  expect(isPaused(g, at)).toBe(true); expect(paidMonths(g, b)).toBe(0); expect(paidMonths(g, a)).toBe(1); expect(lastPayment(g)!.mid).toBe(a);
  expect(eligible(g)).toContain(b); expect(applyPayment(g, { txn, mid: b, name: b }, at)).toBe(false); expect(isPaused(g, at)).toBe(true);
});
test("refund of an old month only lowers the count; a month paid after the refunded one moves up", () => {
  const g = group(3); const a = month(g); month(g); const until = coveredUntil(g), now = until - DAY;
  refundPayment(g, (p) => p.mid === a, now); expect(coveredUntil(g)).toBe(until); expect(paidMonths(g, a)).toBe(0);
  const h = group(3), [x, y] = h.order, t0 = T0 + 31 * DAY; pay(h, x, t0); pay(h, y, t0 + 1000);
  refundPayment(h, (p) => p.mid === x, t0 + 5 * DAY); expect(coveredUntil(h)).toBe(addMonth(t0 + 5 * DAY)); expect(counts(h)).toEqual([0, 1, 0]);
  const k = group(3); pay(k, k.order[0], t0); pay(k, k.order[1], t0 + 1000);
  refundPayment(k, (p) => p.mid === k.order[1], t0 + DAY); expect(coveredUntil(k)).toBe(addMonth(t0));
});
test("one person at a time has the payment screen", () => {
  const g = group(3), [a, b] = g.order, s = spin(g, T0 + 30 * DAY, () => 0), now = backupOpensAt(s);
  expect(takeHold(g, b, now)).toBe(true); expect(canPay(g, a, now)).toBe(false); expect(takeHold(g, a, now)).toBe(false); expect(takeHold(g, b, now)).toBe(true);
  dropHold(g, a); expect(activeHold(g, now)!.mid).toBe(b); dropHold(g, b); expect(takeHold(g, a, now)).toBe(true);
  expect(takeHold(g, b, now + 10 * 60000 - 1)).toBe(false); expect(takeHold(g, b, now + 10 * 60000)).toBe(true);
  holdPending(g, b, now + 11 * 60000); expect(canPay(g, b, now + 12 * 60000)).toBe(false); expect(canPay(g, a, now + 3600000)).toBe(false); expect(canPay(g, a, now + 25 * 3600000)).toBe(true);
  holdPending(g, b, now); pay(g, b, now + DAY); expect(g.billing.hold).toBeUndefined();
});
test("picked person leaves: spin again among who's left", () => {
  const g = group(3), now = T0 + 30 * DAY;
  spin(g, now, () => 0); g.order.shift();
  expect(g.order).toContain(spin(g, now).mid);
});
test("same purchase counts once; a second payment that still gets through pays for the next month", () => {
  const g = group(3), now = T0 + 30 * DAY; spin(g, now);
  expect(applyPayment(g, { txn: "A", mid: g.order[0], name: "" }, now)).toBe(true);
  expect(applyPayment(g, { txn: "A", mid: g.order[0], name: "" }, now)).toBe(false);
  applyPayment(g, { txn: "B", mid: g.order[1], name: "" }, now + 1000);
  expect(coveredUntil(g)).toBe(addMonth(addMonth(now)));
});
test("customer id round trip", () => {
  expect(parseCustomer(customerId("abcdefghij", "abcd1234"))).toEqual({ gid: "abcdefghij", mid: "abcd1234" });
  expect(parseCustomer("$RCAnonymousID:1")).toBeNull();
});
