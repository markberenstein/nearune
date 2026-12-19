// Vicini: phone notifications, the app-icon number, and Nearune's own Slack.
import { sendPush } from "./push";
import { uiTranslateBatch } from "./ui-translate";
import { listGroupIds } from "./storage";
import { changeGroup, dayOf, groupPaused, readGroup, type Group, type Member } from "./circle";
import { turnOf } from "./circle-days";
import { retryErasures } from "./circle-cleanup";
import { HttpErr, post, readBody, type Ctx, type Result } from "./circle-http";

export type PushSub = { kind: "apns" | "fcm"; token: string; at: string };
export type Nudge = { day: string; since: string; count: number };

// ---- Slack ------------------------------------------------------------------

function slack(hook: string | undefined, text: string, tag: string): void {
  console.log("[circle-" + tag + "] " + text);
  if (!hook) return;
  fetch(hook, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) })
    .then((r) => { if (!r.ok) console.error("[slack] circle-" + tag + " post failed status=" + r.status); })
    .catch((e) => console.error("[slack] circle-" + tag + " post error", e));
}
/** Safety alerts go to #nearune-alert, like slackPost in server.ts. */
export const alertSlack = (text: string, tag: string) => slack(Bun.env.SLACK_ALERTS_WEBHOOK_URL || Bun.env.SLACK_WEBHOOK_URL, text, tag);
/** Names go into Slack as plain text: no @channel, links or formatting. */
export const slackSafe = (s: string) => String(s || "").replace(/[<>&*_~`@]/g, "").slice(0, 60);
const TYPES = { friends: "Friends", family: "Family", thruple: "Thruple" };
const label = (g: Group) => "*" + slackSafe(g.name) + "* (" + TYPES[g.groupType] + ", " + g.order.length + "/" + g.maxPeople + ", " + g.id + ")";
/** News about a group. Never counted toward Nearune's join goal (Mark, Dec 15). */
export function groupNews(g: Group, what: "created" | "joined" | "first day", who = ""): void {
  const line = what === "created" ? ":sparkles: Vicini: " + slackSafe(who) + " started " : what === "joined" ? ":tada: Vicini: " + slackSafe(who) + " joined " : ":sunny: Vicini: everyone answered for the first time in ";
  slack(Bun.env.SLACK_WEBHOOK_URL, line + label(g), "news");
}

// ---- sending ------------------------------------------------------------------

/**
 * A line in one language. {0} is a name or a count: it's filled in here and
 * never sent to the translator.
 */
export async function inLang(lang: string | undefined, line: string, slot = "", slot1 = ""): Promise<string> {
  let out = line;
  if (lang && lang !== "en") {
    const t = await Promise.race([uiTranslateBatch([line], lang).catch(() => [] as string[]), new Promise<string[]>((r) => setTimeout(() => r([]), 6000))]);
    out = t[0] || line;
  }
  return out.replace("{0}", () => slot).replace("{1}", () => slot1);
}
/** "3 of 5" in English, "3/5" elsewhere (same as ofN in the app). */
const ofN = (lang: string | undefined, a: number, b: number) => (!lang || lang === "en" ? a + " of " + b : a + "/" + b);

const MAX_PHONES = 3;
export type Note = { title: string; titleSlot?: string; titleSlot1?: string; body: string; bodySlot?: string; tag: string; page?: string };
export async function notify(gid: string, mid: string, n: Note): Promise<boolean> {
  const g = await readGroup(gid), m = g?.members[mid];
  if (!g || !m?.push?.length) return false;
  const [title, body] = await Promise.all([inLang(m.lang, n.title, n.titleSlot, n.titleSlot1), inLang(m.lang, n.body, n.bodySlot)]);
  let ok = false;
  for (const p of m.push) {
    const badge = await badgeOf(p.token, g);
    const r = await sendPush({ kind: p.kind, token: p.token, app: "vicini" }, { title, body, badge, tag: n.tag + "-" + gid, url: "/c/" + gid + (n.page || ""), lang: "en" });
    if (r.ok) { ok = true; lastBadge.set(p.token, badge); }
    if (r.gone) await forgetToken(gid, p.token);
  }
  return ok;
}
async function forgetToken(gid: string, token: string): Promise<void> {
  await changeGroup(gid, (g) => dropToken(g, token)).catch(() => {});
}
function dropToken(g: Group, token: string) {
  for (const m of Object.values(g.members)) if (m.push) { m.push = m.push.filter((x) => x.token !== token); if (!m.push.length) delete m.push; }
}

// ---- the number on the app icon --------------------------------------------------
// How many people still have to answer today, over every group this phone is in.

const groupsOf = new Map<string, Set<string>>(); // phone -> groups
const lastBadge = new Map<string, number>();
function remember(g: Group) {
  for (const m of Object.values(g.members)) for (const p of m.push || []) groupsOf.set(p.token, (groupsOf.get(p.token) || new Set<string>()).add(g.id));
}
export function unanswered(g: Group): number {
  if (g.deleted || groupPaused(g)) return 0;
  const today = g.answers[dayOf(g)] || {};
  return g.order.filter((m) => !today[m]).length;
}
async function badgeOf(token: string, here?: Group): Promise<number> {
  if (here) remember(here);
  let n = 0;
  for (const gid of groupsOf.get(token) || []) {
    const g = gid === here?.id ? here : await readGroup(gid).catch(() => null);
    if (g && !g.deleted && Object.values(g.members).some((m) => m.push?.some((p) => p.token === token))) n += unanswered(g);
  }
  return n;
}
/** Brings every iPhone in the group up to date. Nothing is sent when the number is already right. */
export async function syncBadges(g: Group): Promise<void> {
  remember(g);
  for (const m of Object.values(g.members)) for (const p of m.push || []) {
    if (p.kind !== "apns") continue; // Android has no number to set
    const n = await badgeOf(p.token, g);
    if (lastBadge.get(p.token) === n) continue;
    const r = await sendPush({ kind: "apns", token: p.token, app: "vicini" }, { badge: n, silent: true, tag: "badge" });
    if (r.ok) lastBadge.set(p.token, n);
    if (r.gone) await forgetToken(g.id, p.token);
  }
}

// ---- what gets sent ---------------------------------------------------------------

const quietly = (p: Promise<unknown>) => { p.catch((e) => console.error("[circle-push] failed", e && e.message)); };

/** After an answer: the icon numbers, and "Everyone's in" when it was the last one. */
export function afterAnswer(g: Group, mid: string, completed: boolean): void {
  quietly((async () => {
    if (completed) {
      console.log("[circle-push] everyone's in id=" + g.id);
      if (g.days?.length === 1) groupNews(g, "first day");
      await Promise.all(g.order.filter((m) => m !== mid).map((m) => notify(g.id, m, { title: "Everyone's in", body: "See what everyone in {0} said today.", bodySlot: g.name, tag: "in" })));
    }
    await syncBadges(g);
  })());
}

/** "Maria has joined The Book Club" to everyone already in the group (Mark, Dec 18). Sent after the join is saved. */
export function announceJoin(gid: string, newMid: string): void {
  quietly((async () => {
    const g = await readGroup(gid), who = g?.members[newMid];
    if (!g || g.deleted || !who) return;
    console.log("[circle-push] joined id=" + gid);
    await Promise.all(g.order.filter((m) => m !== newMid).map((m) =>
      notify(gid, m, { title: "{0} has joined {1}", titleSlot: who.name, titleSlot1: g.name, body: "Tap to see their card.", tag: "joined-" + newMid })));
  })());
}

const NUDGE_FROM = 18, NUDGE_TO = 21; // 6 PM to 9 PM where they are
const NUDGE_MAX = 5;                  // in a row without an answer, then quiet until they answer again
export function hourIn(tz: string | null, now: number): number {
  try { return Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: tz || "UTC" }).format(now)); } catch { return 12; }
}
/** The one daily nudge, for a member who hasn't answered by 6 PM their time. */
async function nudge(g: Group, m: Member, now: number): Promise<void> {
  const day = dayOf(g, now), today = g.answers[day] || {};
  if (!m.push?.length || today[m.id] || g.order.length < 2 || m.nudge?.day === day) return;
  const h = hourIn(m.tz, now);
  if (h < NUDGE_FROM || h >= NUDGE_TO) return;
  const since = Object.keys(g.answers).filter((d) => g.answers[d][m.id]).sort().pop() || "";
  const count = m.nudge && m.nudge.since === since ? m.nudge.count : 0;
  if (count >= NUDGE_MAX) return;
  // Saved first, so a restart in the middle never sends it twice.
  const go = await changeGroup(g.id, (x) => {
    const y = x.members[m.id];
    if (!y || y.nudge?.day === day || x.answers[day]?.[m.id]) return false;
    y.nudge = { day, since, count: count + 1 };
    return true;
  });
  if (!go) return;
  const n = g.order.filter((x) => today[x]).length;
  const ok = await notify(g.id, m.id, n
    ? { title: "Your turn: {0} have answered", titleSlot: ofN(m.lang, n, g.order.length), body: "Answer today's question to see what they said.", tag: "turn" }
    : { title: "Today's question is waiting", body: "Be the first in {0} to answer.", bodySlot: g.name, tag: "turn" });
  console.log("[circle-push] nudge id=" + g.id + " " + (ok ? "sent" : "failed") + " n=" + (count + 1));
}

const TURN_FROM = 9, TURN_TO = 12; // their morning
/** "It's your turn to show the group your day", once, unless they already shared something today. */
async function photoTurn(g: Group, m: Member, now: number): Promise<void> {
  const day = dayOf(g, now);
  if (!m.push?.length || m.turnDay === day || turnOf(g, day)?.today !== m.id) return;
  const h = hourIn(m.tz, now);
  if (h < TURN_FROM || h >= TURN_TO || (m.share && dayOf(g, Date.parse(m.share.at)) === day)) return;
  const go = await changeGroup(g.id, (x) => { const y = x.members[m.id]; if (!y || y.turnDay === day) return false; y.turnDay = day; return true; });
  if (!go) return;
  const sent = await notify(g.id, m.id, { title: "It's your turn to show the group your day", body: "Share a photo or video with {0}.", bodySlot: g.name, tag: "photo", page: "/local" });
  console.log("[circle-push] photo turn id=" + g.id + " " + (sent ? "sent" : "failed"));
}

let sweeping = false;
/** Every 10 minutes (server.ts): nudges, and icon numbers after a new day starts. */
export async function viciniSweep(now = Date.now()): Promise<void> {
  const mode = (process.env.GROUP_ROOMS || "").trim().toLowerCase();
  if (sweeping || (mode !== "on" && mode !== "test")) return;
  sweeping = true;
  try {
    await retryErasures().catch((e) => console.error("[circle-cleanup] failed", e && e.message));
    for (const id of await listGroupIds()) {
      try {
        const g = await readGroup(id);
        if (!g || g.deleted || groupPaused(g)) continue;
        for (const mid of [...g.order]) if (g.members[mid]) { await photoTurn(g, g.members[mid], now); await nudge(g, g.members[mid], now); }
        await syncBadges(g);
      } catch (e: any) { console.error("[circle-push] sweep failed id=" + id + " " + (e && e.message)); }
    }
  } finally { sweeping = false; }
}

// ---- requests ----------------------------------------------------------------------

/** The app sends this phone's token after someone says yes to notifications; off removes it. */
export async function notifyAction(c: Ctx): Promise<Result> {
  if (!post(c, "push")) return null;
  const b = await readBody(c.req), token = typeof b.token === "string" ? b.token : "";
  const kind = b.kind === "apns" || b.kind === "fcm" ? b.kind : "";
  const good = kind === "apns" ? /^[0-9a-fA-F]{32,200}$/.test(token) : /^[A-Za-z0-9_:.-]{20,4096}$/.test(token);
  if (!good || (!kind && b.off !== true)) throw new HttpErr(400, "Try that again.");
  await c.change((g, me) => {
    if (b.off === true) { if (me.push) { me.push = me.push.filter((x) => x.token !== token); if (!me.push.length) delete me.push; } return; }
    dropToken(g, token); // this phone may have been someone else here before
    me.push = [...(me.push || []), { kind: kind as "apns" | "fcm", token, at: new Date().toISOString() }].slice(-MAX_PHONES);
  });
  const g = await readGroup(c.id);
  if (g) quietly(syncBadges(g));
  return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
}
