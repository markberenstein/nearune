// Vicini group pass — who pays, when, and whether the group is paused.
//
// Pure rules (no storage, no network) so they can be tested with any date.
// src/circle.ts stores the result inside each group's file.
//
// Mark's rules, Dec 15, 2026:
//   - 30 days free from the day the group is created.
//   - Then one $4.99 group pass a month, paid by one member.
//   - On the due day a "sky spin" picks who pays. Anyone who already paid
//     sits out until everyone has had a turn.
//   - Not paid within 3 days of the spin: anyone can pay, and the person
//     who was picked has the next month instead.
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
//                                reviewer can reach the payment screen

export const TRIAL_DAYS = 30;
export const BACKUP_DAYS = 3;
export const PASS_PRODUCT = "vicini_group_month";
const DAY_MS = 86400000;

export type Payment = { txn: string; mid: string; name: string; at: string; until: string; sandbox?: boolean };
export type Spin = { mid: string; at: string; carried: boolean; among: string[] };
export type Billing = {
  paidUntil?: string;
  payments: Payment[];
  round: string[];   // members who have paid in the current round
  owes?: string;     // picked last time but someone else paid: their turn is next
  spin?: Spin;       // this month's result, cleared once paid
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
  if (!g.billing) g.billing = { payments: [], round: [] };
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

/** Members who can be picked: everyone who hasn't paid in this round. */
export function eligible(g: BilledGroup): string[] {
  const round = g.billing?.round || [];
  const left = g.order.filter((m) => !round.includes(m));
  return left.length ? left : [...g.order];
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
  const at = new Date(now).toISOString();
  if (b.owes && g.order.includes(b.owes)) {
    b.spin = { mid: b.owes, at, carried: true, among: [b.owes] };
  } else {
    const among = eligible(g);
    b.spin = { mid: among[pick(among.length)], at, carried: false, among };
  }
  return b.spin;
}

export function backupOpensAt(s: Spin, gid = ""): number { return Date.parse(s.at) + (isDueGroup(gid) ? 0 : BACKUP_DAYS * DAY_MS); }

export function canPay(g: BilledGroup, mid: string, now = Date.now()): boolean {
  if (!isPaused(g, now)) return false;
  const s = currentSpin(g);
  return !!s && (s.mid === mid || now >= backupOpensAt(s, g.id));
}

/** Adds one confirmed purchase. Returns false if it was already counted. */
export function applyPayment(g: BilledGroup, p: { txn: string; mid: string; name: string; sandbox?: boolean }, now = Date.now()): boolean {
  const b = billingOf(g);
  if (b.payments.some((x) => x.txn === p.txn)) return false;
  // Paid while paused: the month starts now, so paused days aren't charged.
  // Paid while covered (two people at once): the month is added to the end.
  const from = Math.max(now, coveredUntil(g));
  const until = new Date(isDueGroup(g.id) ? from + 3600000 : addMonth(from)).toISOString();
  b.paidUntil = until;
  b.payments.push({ txn: p.txn, mid: p.mid, name: p.name, at: new Date(now).toISOString(), until, ...(p.sandbox ? { sandbox: true } : {}) });
  const s = currentSpin(g);
  if (s && s.mid !== p.mid) b.owes = s.mid;
  else if (b.owes === p.mid) delete b.owes;
  if (g.order.every((m) => b.round.includes(m))) b.round = [];
  if (!b.round.includes(p.mid)) b.round.push(p.mid);
  delete b.spin;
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
export async function confirmedPasses(gid: string, mid: string): Promise<{ txn: string; sandbox: boolean }[]> {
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
    .map((x) => ({ txn: String(x.store_transaction_id || x.id || ""), sandbox: !!x.is_sandbox }))
    .filter((x) => x.txn);
}
