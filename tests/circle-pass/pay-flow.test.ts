// The whole payment flow through the real routes, with a pretend RevenueCat.
import { afterAll, beforeEach, expect, test } from "bun:test";
import { act, call, joinGroup, makeGroup, state, type Phone } from "../circle-features/harness";
import { changeGroup, readGroup } from "../../src/circle";

const DAY = 86400000, ENV = { VICINI_BILLING: "on", VICINI_REVENUECAT_SECRET: "x", VICINI_REVENUECAT_WEBHOOK: "hook", VICINI_REVENUECAT_API: "https://rc.test/v1" };
type Buy = { store_transaction_id: string; purchase_date: string; is_sandbox: boolean };
const shop = { down: false, buys: new Map<string, Buy[]>(), n: 0 };
const before = globalThis.fetch;
globalThis.fetch = (async (u: any, o: any) => {
  const url = new URL(String(u?.url || u)); if (url.host !== "rc.test") return before(u, o);
  if (shop.down) return new Response("busy", { status: 503 });
  return Response.json({ subscriber: { non_subscriptions: { vicini_group_month: shop.buys.get(decodeURIComponent(url.pathname.split("/").pop()!)) || [] } } });
}) as any;
beforeEach(() => { Object.assign(process.env, ENV); delete process.env.VICINI_DUE_GROUPS; shop.down = false; });
afterAll(() => { for (const k of [...Object.keys(ENV), "VICINI_DUE_GROUPS"]) delete process.env[k]; globalThis.fetch = before; });

const customer = (p: Phone) => "vicini_" + p.id + "_" + p.mid;
const buy = (p: Phone, sandbox = false) => { const b = { store_transaction_id: "GPA." + ++shop.n, purchase_date: new Date(Date.now() - shop.n * 5000).toISOString(), is_sandbox: sandbox }; shop.buys.set(customer(p), [...(shop.buys.get(customer(p)) || []), b]); return b; };
const hook = (event: any, auth = "hook") => call("POST", "/circle/api/pass-webhook", { event }, undefined, { authorization: auth });
/** The free month, or the month paid for, ended a while ago. */
const monthOver = (id: string, ago = 60000) => changeGroup(id, (g) => {
  const at = new Date(Date.now() - ago).toISOString();
  if (g.billing?.paidUntil) g.billing.paidUntil = at; else g.createdAt = new Date(Date.now() - 30 * DAY - ago).toISOString();
});
const threeDaysOn = (id: string) => changeGroup(id, (g) => { g.billing!.spin!.at = new Date(Date.now() - 3 * DAY - 1000).toISOString(); });
const who = (ps: Phone[], mid: string) => ps.find((p) => p.mid === mid)!;
const token = async (p: Phone) => (await state(p)).invite.split("/j/")[1];
async function oneMonth(ps: Phone[]): Promise<string> {
  await monthOver(ps[0].id); const s = (await act(ps[0], "spin")).d, p = who(ps, s.pass.spin.mid);
  for (const q of ps) expect((await act(q, "spin")).d.pass.spin).toEqual(s.pass.spin); // same for everyone, however often it's opened
  expect((await act(p, "hold")).d.held).toBe(true); buy(p); const r = await act(p, "paid"); expect(r.d.added).toBe(1); expect(r.d.pass.paused).toBe(false);
  return p.mid;
}

test("through the server: 2, 3, 4 and 6 people, two full rounds, everyone pays once a round", async () => {
  for (const n of [2, 3, 4, 6]) {
    const ps = await makeGroup(["A", "B", "C", "D", "E", "F"].slice(0, n)), seq: string[] = [];
    expect((await state(ps[0])).pass).toMatchObject({ paused: false, trial: true });
    for (let i = 0; i < n * 2; i++) seq.push(await oneMonth(ps));
    expect(new Set(seq.slice(0, n)).size).toBe(n); expect(new Set(seq.slice(n)).size).toBe(n); for (let i = 1; i < seq.length; i++) expect(seq[i]).not.toBe(seq[i - 1]);
    console.log("[result] group of " + n + ": " + seq.map((m) => "ABCDEF"[ps.findIndex((p) => p.mid === m)]).join(" "));
  }
}, 60000);
test("nothing counts before the store confirms it; a failed check charges nobody", async () => {
  const ps = await makeGroup(["A", "B", "C"]); await monthOver(ps[0].id); const p = who(ps, (await act(ps[0], "spin")).d.pass.spin.mid);
  expect((await act(p, "paid")).d).toMatchObject({ added: 0, pass: { paused: true } });
  shop.down = true; expect((await act(p, "hold")).status).toBe(503); expect((await act(p, "paid")).status).toBe(503); shop.down = false;
  expect((await act(p, "answer", { text: "x" })).status).toBe(402); buy(p); await act(p, "paid"); expect((await act(p, "answer", { text: "x" })).status).toBe(200);
  expect((await act(p, "paid")).d.added).toBe(0); // the same purchase never counts twice
});
test("two people try to pay at once: one gets the payment screen, the other is told who", async () => {
  const ps = await makeGroup(["A", "B", "C"]); await monthOver(ps[0].id); const mid = (await act(ps[0], "spin")).d.pass.spin.mid; await threeDaysOn(ps[0].id);
  const two = [who(ps, mid), ps.find((p) => p.mid !== mid)!], r = await Promise.all(two.map((p) => act(p, "hold")));
  expect(r.filter((x) => x.d.held).length).toBe(1);
  const w = r.findIndex((x) => x.d.held), winner = two[w], loser = two[1 - w], seen = (await state(loser)).pass;
  expect(seen.canPay).toBe(false); expect(seen.paying.mid).toBe(winner.mid);
  // The screen is closed without paying: the other one can.
  await act(winner, "hold", { off: true }); expect((await act(loser, "hold")).d.held).toBe(true);
  buy(loser); await act(loser, "paid"); const g = (await readGroup(loser.id))!; expect(g.billing!.payments.length).toBe(1); expect((await act(winner, "hold")).d.held).toBe(false);
});
test("a purchase whose phone went quiet is counted before anyone is offered the month again", async () => {
  const ps = await makeGroup(["A", "B", "C"]); await monthOver(ps[0].id); const p = who(ps, (await act(ps[0], "spin")).d.pass.spin.mid), q = ps.find((x) => x !== p)!; await threeDaysOn(p.id);
  await act(p, "hold"); buy(p); await changeGroup(p.id, (g) => { g.billing!.hold!.until = new Date(Date.now() - 1).toISOString(); });
  const r = (await act(q, "hold")).d; expect(r.held).toBe(false); expect(r.pass.paused).toBe(false); expect(r.pass.lastPaid.name).toBe("ABC"[ps.indexOf(p)]);
});
test("a payment waiting for approval keeps the others out; if a second one still lands, it pays for next month", async () => {
  const ps = await makeGroup(["A", "B", "C"]); await monthOver(ps[0].id); const p = who(ps, (await act(ps[0], "spin")).d.pass.spin.mid), q = ps.find((x) => x !== p)!; await threeDaysOn(p.id);
  await act(p, "hold"); await act(p, "hold", { pending: true }); expect((await state(q)).pass).toMatchObject({ canPay: false, paying: { mid: p.mid, pending: true } }); expect((await act(q, "hold")).d.held).toBe(false); expect((await act(p, "hold")).d.held).toBe(false);
  buy(q); buy(p); await Promise.all([hook({ type: "NON_RENEWING_PURCHASE", app_user_id: customer(p) }), hook({ type: "NON_RENEWING_PURCHASE", app_user_id: customer(q) }), act(p, "paid"), act(q, "paid")]);
  const g = (await readGroup(p.id))!; expect(g.billing!.payments.length).toBe(2); expect(new Set(g.billing!.payments.map((x) => x.mid)).size).toBe(2);
  const days = (Date.parse(g.billing!.paidUntil!) - Date.now()) / DAY; expect(days).toBeGreaterThan(58); expect(days).toBeLessThan(63);
});
test("a refund through the webhook: the month ends, the count drops, and the group spins again", async () => {
  const ps = await makeGroup(["A", "B", "C"]); await oneMonth(ps); const last = who(ps, await oneMonth(ps)); const txn = shop.buys.get(customer(last))!.at(-1)!.store_transaction_id;
  expect((await hook({ type: "CANCELLATION", cancel_reason: "CUSTOMER_SUPPORT", transaction_id: txn }, "wrong")).status).toBe(401); expect((await state(last)).pass.paused).toBe(false);
  // RevenueCat may have moved the purchase to someone else since: the store's number decides.
  const ev = { type: "CANCELLATION", cancel_reason: "CUSTOMER_SUPPORT", product_id: "vicini_group_month", transaction_id: txn, app_user_id: "vicini_abcdefghij_abcd1234" };
  expect((await hook(ev)).status).toBe(200); expect((await hook(ev)).status).toBe(200);
  const s = await state(last); expect(s.pass.paused).toBe(true); expect(s.pass.spin).toBeNull(); expect(s.pass.among).toContain(last.mid); expect(s.pass.among.length).toBe(2);
  expect((await act(last, "paid")).d).toMatchObject({ added: 0, pass: { paused: true } }); // the refunded purchase can't reopen it
});
test("a refund under another number is found by buyer and time; one that comes first can never count", async () => {
  const ps = await makeGroup(["A", "B"]); const p = who(ps, await oneMonth(ps)), b = shop.buys.get(customer(p))!.at(-1)!;
  await hook({ type: "CANCELLATION", product_id: "vicini_group_month:buy-month", transaction_id: "other", purchased_at_ms: Date.parse(b.purchase_date), app_user_id: customer(p) }); expect((await state(p)).pass.paused).toBe(true);
  const q = who(ps, (await act(p, "spin")).d.pass.spin.mid); expect(q).not.toBeUndefined(); const early = buy(q);
  await hook({ type: "CANCELLATION", product_id: "vicini_group_month", transaction_id: early.store_transaction_id, app_user_id: customer(q) });
  expect((await act(q, "paid")).d).toMatchObject({ added: 0, pass: { paused: true } });
});
test("free test purchases count only in the test and reviewer groups", async () => {
  const ps = await makeGroup(["A", "B"]); await monthOver(ps[0].id); const p = who(ps, (await act(ps[0], "spin")).d.pass.spin.mid); buy(p, true);
  expect((await act(p, "paid")).d).toMatchObject({ added: 0, pass: { paused: true } });
  process.env.VICINI_DUE_GROUPS = p.id; const r = (await act(p, "paid")).d; expect(r).toMatchObject({ added: 1, pass: { paused: false } }); expect(Date.parse(r.pass.until) - Date.now()).toBeLessThan(3600001);
});
test("one payment is for one group only", async () => {
  const a = await makeGroup(["A", "B"]), b = await makeGroup(["A", "B"]); const p = who(a, await oneMonth(a)); await monthOver(b[0].id); await act(b[0], "spin");
  shop.buys.set(customer(b[0]), shop.buys.get(customer(p))!); expect((await act(b[0], "paid")).d).toMatchObject({ added: 0, pass: { paused: true } });
});
test("joining right after a full round, and leaving while picked", async () => {
  const ps = await makeGroup(["A", "B", "C"]); for (let i = 0; i < 3; i++) await oneMonth(ps);
  const n = await joinGroup(ps[0].id, await token(ps[0]), "New"); await monthOver(n.id); expect((await state(n)).pass.among.length).toBe(3);
  const all = [...ps, n], picked = who(all, (await act(n, "spin")).d.pass.spin.mid); await act(picked, "leave"); const rest = all.filter((p) => p !== picked), s = (await state(rest[0])).pass;
  expect(s.spin).toBeNull(); expect(s.among).not.toContain(picked.mid); const again = (await act(rest[0], "spin")).d.pass.spin; expect(rest.map((p) => p.mid)).toContain(again.mid);
});
test("a group saved before this change keeps working", async () => {
  const ps = await makeGroup(["A", "B", "C"]); await changeGroup(ps[0].id, (g) => { (g as any).billing = { payments: [], round: [] }; }); expect((await state(ps[0])).pass.trial).toBe(true);
  const seq = [await oneMonth(ps), await oneMonth(ps), await oneMonth(ps)]; expect(new Set(seq).size).toBe(3);
});
