// Vicini group pass — who pays, when, and whether the group is paused.
//
// Pure rules (no storage, no network) so they can be tested with any date.
// src/circle.ts stores the result inside each group's file.
//
// Mark's rules, Dec 15, 2026:
//   - 30 days free from the day the group is created.
//   - Then one $4.99 group pass a month, paid by one member.
//   - On the due day a "sky spin" picks who pays, at random among the members
//     with the fewest paid months. On a tie, not last month's payer, unless
//     they're the only one left.
//   - Not paid within 3 days of the spin: anyone can pay. The month counts for
//     whoever paid; the person who was picked stays in the spin.
//   - Only purchases confirmed by the store count. A refund takes the month
//     off the count, and ends it if it's still running.
//   - Someone new starts at the group's lowest count.
//   - One person at a time has the payment screen (the hold).
//   - Until someone pays, the group is paused: answers and cards stay
//     visible, no new question and no answering.
//
// Railway variables (all off/empty by default, so nothing changes until set):
//   VICINI_BILLING=on            turns the pass on for every group (needs the secret too)
//   VICINI_REVENUECAT_SECRET     RevenueCat secret key, to confirm purchases
//   VICINI_REVENUECAT_WEBHOOK    the Authorization value set on RevenueCat's webhook
//   VICINI_DUE_GROUPS            group ids (comma separated) for testing and store review:
//                                the free month counts as over, anyone can pay right
//                                after the spin, and a pass lasts 1 hour, so every
//                                reviewer can reach the payment screen. Free test
//                                purchases (sandbox) count only in these groups

export const TRIAL_DAYS = 30;
export const BACKUP_DAYS = 3;
export const PASS_PRODUCT = "vicini_group_month";
const DAY_MS = 86400000, MIN_MS = 60000;
export const HOLD_MINUTES = 10;
export const PENDING_HOURS = 24; // a payment waiting for approval (Ask to Buy, cash)

/** One confirmed purchase and the month it pays for. Kept after a refund, so it can't count again. */
export type Payment = {
  txn: string; mid: string; name: string; at: string; from?: string; until: string;
  picked?: string;      // who the spin had picked, when someone covered for them
  boughtAt?: string;    // when the store says it was bought
  sandbox?: boolean; refundedAt?: string;
};
export type Spin = { mid: string; at: string; among: string[] };
export type Hold = { mid: string; until: string; pending?: boolean };
export type Billing = {
  paidUntil?: string;
  payments: Payment[];
  base?: Record<string, number>; // what someone who joined later started at
  spin?: Spin;       // this month's result, cleared once paid
  hold?: Hold;       // who has the payment screen open
};
type BilledGroup = { id: string; createdAt: string; order: string[]; billing?: Billing };

const list = (v: string | undefined) => (v || "").split(",").map((s) => s.trim()).filter(Boolean);

export const isDueGroup = (gid: string) => list(process.env.VICINI_DUE_GROUPS).includes(gid);

export function billingOn(g: { id: string }): boolean {
  if (isDueGroup(g.id)) return true;
  // The demo group stays open for every reviewer, however old it gets.
  if (list(process.env.VICINI_DEMO_GROUPS).some((x) => x.split(":")[0] === g.id)) return false;
  // Never pause groups while there's no way to confirm a payment.
  return (process.env.VICINI_BILLING || "").trim().toLowerCase() === "on" && !!(process.env.VICINI_REVENUECAT_SECRET || "").trim();
}

export function billingOf(g: BilledGroup): Billing {
  if (!g.billing) g.billing = { payments: [] };
  return g.billing;
}

/** When the free month or the last paid month ends. */
export function coveredUntil(g: BilledGroup): number {
  if (g.billing?.paidUntil) return Date.parse(g.billing.paidUntil);
  const created = Date.parse(g.createdAt);
  return isDueGroup(g.id) ? created : created + TRIAL_DAYS * DAY_MS;
}

/** When the 30 free days end, for a group still in them. Sent even while the pass is off. */
export function freeUntil(g: BilledGroup, now = Date.now()): string | null {
  const end = Date.parse(g.createdAt) + TRIAL_DAYS * DAY_MS;
  return g.billing?.paidUntil || isDueGroup(g.id) || end <= now ? null : new Date(end).toISOString();
}

export function isPaused(g: BilledGroup, now = Date.now()): boolean {
  return billingOn(g) && now >= coveredUntil(g);
}

/** One calendar month later; Jan 31 goes to Feb 28, not into March. */
export function addMonth(ms: number): number {
  const d = new Date(ms);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + 1);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.getTime();
}

/** Confirmed months this member has paid here, refunds left out. Someone who joined later starts at the lowest count. */
export function paidMonths(g: BilledGroup, mid: string): number {
  return (g.billing?.base?.[mid] || 0) + (g.billing?.payments || []).filter((p) => p.mid === mid && !p.refundedAt).length;
}
const lowest = (g: BilledGroup) => g.order.length ? Math.min(...g.order.map((m) => paidMonths(g, m))) : 0;

/** Call before a new member is added to the group. */
export function startCount(g: BilledGroup, mid: string): void {
  const low = lowest(g);
  if (low) (billingOf(g).base ||= {})[mid] = low;
}
export function forgetCount(g: BilledGroup, mid: string): void {
  if (g.billing?.base) delete g.billing.base[mid];
  if (g.billing?.hold?.mid === mid) delete g.billing.hold;
}
export function lastPayment(g: BilledGroup): Payment | null {
  return (g.billing?.payments || []).filter((p) => !p.refundedAt).pop() || null;
}

/** Members who can be picked: the fewest paid months, and on a tie not last month's payer. */
export function eligible(g: BilledGroup): string[] {
  const low = lowest(g), tied = g.order.filter((m) => paidMonths(g, m) === low);
  const last = lastPayment(g)?.mid, others = tied.filter((m) => m !== last);
  return others.length ? others : tied;
}

/** This month's spin, ignoring one that landed on somebody who has since left. */
export function currentSpin(g: BilledGroup): Spin | null {
  const s = g.billing?.spin;
  return s && g.order.includes(s.mid) ? s : null;
}

function fairIndex(n: number): number {
  // Drop the uneven tail so every member has exactly the same chance.
  const limit = Math.floor(0x100000000 / n) * n;
  for (;;) {
    const x = crypto.getRandomValues(new Uint32Array(1))[0];
    if (x < limit) return x % n;
  }
}

/** Spins once; everyone after the first person gets the same result. */
export function spin(g: BilledGroup, now = Date.now(), pick = fairIndex): Spin {
  const done = currentSpin(g);
  if (done) return done;
  const b = billingOf(g);
  const among = eligible(g);
  b.spin = { mid: among[pick(among.length)], at: new Date(now).toISOString(), among };
  return b.spin;
}

export function backupOpensAt(s: Spin, gid = ""): number { return Date.parse(s.at) + (isDueGroup(gid) ? 0 : BACKUP_DAYS * DAY_MS); }

/** Who is paying right now, if anyone. */
export function activeHold(g: BilledGroup, now = Date.now()): Hold | null {
  const h = g.billing?.hold;
  return h && g.order.includes(h.mid) && now < Date.parse(h.until) ? h : null;
}

export function canPay(g: BilledGroup, mid: string, now = Date.now()): boolean {
  if (!isPaused(g, now)) return false;
  const h = activeHold(g, now);
  if (h && (h.mid !== mid || h.pending)) return false;
  const s = currentSpin(g);
  return !!s && (s.mid === mid || now >= backupOpensAt(s, g.id));
}

/** Taken before the store opens, so two people can't pay for the same month. False: someone else has it. */
export function takeHold(g: BilledGroup, mid: string, now = Date.now()): boolean {
  if (!canPay(g, mid, now)) return false;
  // Short in the reviewers' group, so one of them closing the app never locks out the next.
  billingOf(g).hold = { mid, until: new Date(now + (isDueGroup(g.id) ? 2 : HOLD_MINUTES) * MIN_MS).toISOString() };
  return true;
}
/** The store will finish this payment later: nobody else pays while it waits. */
export function holdPending(g: BilledGroup, mid: string, now = Date.now()): void {
  const h = activeHold(g, now);
  if (!isPaused(g, now) || (h && h.mid !== mid)) return;
  billingOf(g).hold = { mid, pending: true, until: new Date(now + (isDueGroup(g.id) ? 2 : PENDING_HOURS * 60) * MIN_MS).toISOString() };
}
export function dropHold(g: BilledGroup, mid: string): void {
  if (g.billing?.hold?.mid === mid && !g.billing.hold.pending) delete g.billing.hold;
}

const passEnd = (g: BilledGroup, from: number) => isDueGroup(g.id) ? from + 3600000 : addMonth(from);

/** Adds one confirmed purchase. Returns false if it was already counted. */
export function applyPayment(g: BilledGroup, p: { txn: string; mid: string; name: string; sandbox?: boolean; boughtAt?: string }, now = Date.now()): boolean {
  const b = billingOf(g);
  if (b.payments.some((x) => x.txn === p.txn)) return false;
  // Paid while paused: the month starts now, so paused days aren't charged.
  // Paid while covered (a slow payment after someone else's): it pays for the
  // next month, and counts for the person who paid it.
  const from = Math.max(now, coveredUntil(g)), s = currentSpin(g);
  b.paidUntil = new Date(passEnd(g, from)).toISOString();
  b.payments.push({
    txn: p.txn, mid: p.mid, name: p.name, at: new Date(now).toISOString(), from: new Date(from).toISOString(), until: b.paidUntil,
    ...(s && s.mid !== p.mid ? { picked: s.mid } : {}), ...(p.boughtAt ? { boughtAt: p.boughtAt } : {}), ...(p.sandbox ? { sandbox: true } : {}),
  });
  delete b.spin;
  delete b.hold;
  return true;
}

/**
 * The store gave the money back: the month stops counting for whoever paid it.
 * If it's still running it ends now (a month paid after it moves up). Returns
 * false if there's no such payment, or it was already taken off.
 */
export function refundPayment(g: BilledGroup, is: (p: Payment) => boolean, now = Date.now()): boolean {
  const b = g.billing, p = b?.payments.find((x) => !x.refundedAt && is(x));
  if (!b || !p) return false;
  p.refundedAt = new Date(now).toISOString();
  if (Date.parse(p.until) <= now) return true;
  const start = (x: Payment) => Date.parse(x.from || x.at);
  let end = Math.max(now, start(p));
  for (const x of b.payments) {
    if (x.refundedAt || start(x) < Date.parse(p.until)) continue;
    x.from = new Date(end).toISOString();
    end = passEnd(g, end);
    x.until = new Date(end).toISOString();
  }
  b.paidUntil = new Date(end).toISOString();
  // Refunded before the free month was even over: it's simply free until then.
  if (!lastPayment(g) && !isDueGroup(g.id) && end <= Date.parse(g.createdAt) + TRIAL_DAYS * DAY_MS) delete b.paidUntil;
  return true;
}

// ---- RevenueCat ---------------------------------------------------------

// One RevenueCat customer per member per group, so a purchase says which
// group it's for.
export const customerId = (gid: string, mid: string) => "vicini_" + gid + "_" + mid;
export function parseCustomer(id: string): { gid: string; mid: string } | null {
  const m = String(id || "").match(/^vicini_([a-z0-9]{10})_([a-z0-9]{8})$/);
  return m ? { gid: m[1], mid: m[2] } : null;
}

/** Group passes RevenueCat has confirmed with Apple or Google for this member. */
export async function confirmedPasses(gid: string, mid: string): Promise<{ txn: string; sandbox: boolean; boughtAt?: string }[]> {
  const secret = (process.env.VICINI_REVENUECAT_SECRET || "").trim();
  if (!secret) throw new Error("VICINI_REVENUECAT_SECRET is not set");
  const base = process.env.VICINI_REVENUECAT_API || "https://api.revenuecat.com/v1";
  const r = await fetch(base + "/subscribers/" + encodeURIComponent(customerId(gid, mid)), {
    headers: { authorization: "Bearer " + secret }, signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error("RevenueCat answered " + r.status);
  const d: any = await r.json();
  const buys: any[] = d?.subscriber?.non_subscriptions?.[PASS_PRODUCT] || [];
  return buys
    .map((x) => ({ txn: String(x.store_transaction_id || x.id || ""), sandbox: !!x.is_sandbox, boughtAt: x.purchase_date ? String(x.purchase_date) : undefined }))
    // A test purchase costs nothing, so it only counts in the test and reviewer groups.
    .filter((x) => x.txn && (!x.sandbox || isDueGroup(gid)));
}
