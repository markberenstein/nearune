// bun test tests/circle-pass
import { expect, test, beforeEach } from "bun:test";
import { addMonth, applyPayment, canPay, coveredUntil, eligible, isPaused, spin, backupOpensAt, parseCustomer, customerId } from "../../src/circle-billing";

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
test("backup after 3 days; the picked person has next month", () => {
  const g = group(4), now = T0 + 30 * DAY;
  const s = spin(g, now, () => 0);
  const other = g.order[2];
  expect(canPay(g, other, backupOpensAt(s) - 1)).toBe(false);
  expect(canPay(g, other, backupOpensAt(s))).toBe(true);
  const at = backupOpensAt(s) + DAY;
  pay(g, other, at);
  expect(coveredUntil(g)).toBe(addMonth(at)); // paused days aren't charged
  const next = spin(g, coveredUntil(g));
  expect(next.mid).toBe(s.mid); expect(next.carried).toBe(true);
  pay(g, s.mid, coveredUntil(g));
  expect(g.billing.owes).toBeUndefined();
  expect(eligible(g).sort()).toEqual([g.order[1], g.order[3]]);
});
test("picked person leaves: spin again among who's left", () => {
  const g = group(3), now = T0 + 30 * DAY;
  spin(g, now, () => 0); g.order.shift();
  expect(g.order).toContain(spin(g, now).mid);
});
test("same purchase counts once; two people at once gives two months", () => {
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
