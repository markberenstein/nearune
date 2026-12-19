// Vicini, Nearune's group app (working name "Nearune Circle") — Stage 1
// (docs/GROUP_ROOMS.md).
//
// Group rooms of up to 6 people (3 for a Thruple), web-first at /circle,
// behind the GROUP_ROOMS switch:
//   GROUP_ROOMS unset/"off" → every /circle and /c/ address is a 404
//   GROUP_ROOMS="test"      → only browsers that opened /circle?t=<GROUP_ROOMS_TEST>
//                             (a cookie remembers it; invite links carry it)
//   GROUP_ROOMS="on"        → open to everyone
//
// Groups are stored apart from two-person rooms, as side files
// circle/<id>.json, so no existing sweep (badges, reminders, QA, admin)
// ever sees them. Nothing here touches a two-person room.

import { readSideFile, writeSideFile } from "./storage";
import { currentWeather } from "./weather";
import { resolveLocationInfo, isCityLevelLocation, isBlockedLocation } from "./geo";
import { buildPageHtml } from "./page";
import { buildCirclePageHtml } from "./circle-page";
import { circleLegalPage } from "./circle-legal";
import {
  activeHold, applyPayment, backupOpensAt, billingOn, canPay, confirmedPasses, coveredUntil, currentSpin, customerId, dropHold, eligible, forgetCount,
  freeUntil, holdPending, isDueGroup, isPaused, lastPayment, parseCustomer, refundPayment, spin, startCount, takeHold, PASS_PRODUCT, type Billing,
} from "./circle-billing";
import { cleanLang, localize, localizeSaid } from "./circle-lang";
import { PER_ROUND, curtainOpen, ensureRound, gameView, nextRound, play, validPicks, type Game } from "./circle-game";
import { HttpErr, type Ctx } from "./circle-http";
import { localAction } from "./circle-local";
import { MEDIA_ACTIONS, deleteMemberFiles, forgetMember, isBlocked, mediaAction, shareView, type LinkShare, type Report, type Share } from "./circle-media";
import { daysView, leaveTurn, markDay, settleTurn, turnOf, type Turn } from "./circle-days";
import { NHIE_ACTIONS, forgetNhie, nhieAction, type Nhie } from "./circle-nhie";
import { VOICE_ACTIONS, dropVoice, voiceAction, type Voice } from "./circle-voice";
import { ensureVoiceDay, voiceGameView, type VoiceGame } from "./circle-voice-game";
import { COMMENT_ACTIONS, commentAction, commentsView, forgetComments, trimComments, type Comments } from "./circle-comments";
import { PUZZLE_ACTIONS, ensureLoader, forgetPuzzle, puzzleAction, type Puzzle } from "./circle-puzzle";
import { circleCard, circleIcon, linkPreview } from "./circle-card";
import { CONNECT_ACTIONS, connectAction, connectView, connectedCard, dropConnection, type Connected } from "./circle-connect";
import { circlePlaces } from "./circle-places";
import { demoTick } from "./circle-demo";
import { afterAnswer, announceJoin, groupNews, notifyAction, type Nudge, type PushSub } from "./circle-notify";

export type GroupType = "friends" | "family" | "thruple";

export type Member = {
  id: string;
  name: string;
  location: string;
  tz: string | null;
  keyHash: string;
  lang?: string;                        // what they read the group in ("es"); missing = English
  moreKeys?: string[];                  // other devices this member opened the group on
  open?: { code: string; at: string };  // lets a Nearune room open the group as this member
  joinedAt: string;
  share?: Share;        // their one photo or video (src/circle-media.ts)
  link?: LinkShare;     // their one link
  blocked?: string[];   // members this person hid from their own screens
  push?: PushSub[];     // phones that said yes to notifications (src/circle-notify.ts)
  nudge?: Nudge;        // the last daily nudge
  turnDay?: string;     // the last day they were asked to show their day
  nearune?: Connected;  // their own Nearune (src/circle-connect.ts)
  voice?: Voice;        // their own voice, at ElevenLabs (src/circle-voice.ts)
};

export type Group = {
  id: string;
  kind: "group";
  name: string;
  groupType: GroupType;
  maxPeople: number;
  createdAt: string;
  createdBy: string;
  tz: string | null;
  invite: { token: string; at: string };
  members: Record<string, Member>;
  order: string[];
  answers: Record<string, Record<string, { text: string; at: string }>>;
  deleted?: boolean;
  billing?: Billing;
  game?: Game;  // Thruple game show (src/circle-game.ts)
  voiceGame?: VoiceGame; // Thruple voice of the day (src/circle-voice-game.ts)
  days?: string[];    // complete days (src/circle-days.ts)
  puzzle?: Puzzle;    // src/circle-puzzle.ts
  nhie?: Nhie;        // Never Have I Ever (src/circle-nhie.ts)
  comments?: Comments;
  turn?: Turn;        // whose day it is to share a photo
  reports?: Report[]; // never sent to phones
};

const MAX_BY_TYPE: Record<GroupType, number> = { friends: 6, family: 6, thruple: 3 };

// ---- switch -------------------------------------------------------------

function mode(): "off" | "test" | "on" {
  const v = (process.env.GROUP_ROOMS || "").trim().toLowerCase();
  return v === "on" ? "on" : v === "test" ? "test" : "off";
}
function testSecret(): string { return (process.env.GROUP_ROOMS_TEST || "").trim(); }
function cookieOf(req: Request, name: string): string {
  const c = req.headers.get("cookie") || "";
  const m = c.match(new RegExp("(?:^|;\\s*)" + name + "=([^;]+)"));
  return m ? decodeURIComponent(m[1]) : "";
}
// Returns null when allowed, or a reason it isn't.
function gate(req: Request, url: URL): { allowed: boolean; setCookie: boolean } {
  const m = mode();
  if (m === "on") return { allowed: true, setCookie: false };
  if (m === "off") return { allowed: false, setCookie: false };
  const s = testSecret();
  if (!s) return { allowed: false, setCookie: false };
  if (url.searchParams.get("t") === s) return { allowed: true, setCookie: true };
  return { allowed: cookieOf(req, "circle_t") === s, setCookie: false };
}

// ---- storage ------------------------------------------------------------

const cache = new Map<string, Group | null>();
const chains = new Map<string, Promise<unknown>>();
const sideKey = (id: string) => "circle/" + id + ".json";
const ID_RE = /^[a-z0-9]{10}$/;

async function loadGroup(id: string): Promise<Group | null> {
  if (!ID_RE.test(id)) return null;
  if (cache.has(id)) return cache.get(id) || null;
  let g: Group | null = null;
  // A storage hiccup must not look like "this group doesn't exist": phones
  // forget a group on that answer. Say "try again" and don't remember it.
  try {
    const raw = await readSideFile(sideKey(id));
    if (raw) g = JSON.parse(raw);
  } catch (e: any) {
    console.log("[circle] read failed id=" + id + " " + (e && e.message));
    throw new HttpErr(503, "Couldn't open the group just now. Try again in a minute.");
  }
  // Two requests can read at once: keep the copy that got there first.
  if (cache.has(id)) return cache.get(id) || null;
  cache.set(id, g);
  return g;
}
// Every change to a group runs one at a time, so two people answering at
// the same moment can't overwrite each other.
function mutate<T>(id: string, fn: (g: Group) => T | Promise<T>): Promise<T> {
  const prev = chains.get(id) || Promise.resolve();
  const next = prev.catch(() => {}).then(async () => {
    const g = await loadGroup(id);
    if (!g || g.deleted) throw new HttpErr(404, "This group doesn't exist any more.");
    const out = await fn(g);
    cache.set(id, g);
    await writeSideFile(sideKey(id), JSON.stringify(g));
    return out;
  });
  chains.set(id, next);
  return next as Promise<T>;
}
// For the files that work on groups by themselves (src/circle-notify.ts).
export function readGroup(id: string): Promise<Group | null> { return loadGroup(id); }
export function changeGroup<T>(id: string, fn: (g: Group) => T | Promise<T>): Promise<T> { return mutate(id, fn); }
export function groupPaused(g: Group): boolean { return isPaused(g); }
/** The group's day right now: it turns over at midnight where the group was started. */
export function dayOf(g: Group, now = Date.now()): string { return dayKeyIn(g.tz, new Date(now)); }

async function createGroup(g: Group) {
  cache.set(g.id, g);
  await writeSideFile(sideKey(g.id), JSON.stringify(g));
}

// ---- helpers ------------------------------------------------------------

function randId(len: number, alphabet = "abcdefghijklmnopqrstuvwxyz0123456789") {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  let s = "";
  for (const b of bytes) s += alphabet[b % alphabet.length];
  return s;
}
async function sha(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function clean(v: any, max: number) { return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max); }
function dayKeyIn(tz: string | null, at = new Date()) {
  try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz || "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(at); }
  catch { return at.toISOString().slice(0, 10); }
}
const DAY_MS = 86400000;
const keyMs = (k: string) => Date.parse(k + "T00:00:00Z");

// Question pools come straight from Nearune's own lists, so a fix there
// reaches Circle too. Questions that speak as one person to another
// ("…you wish I'd seen?") are left out; "we" and "us" read as the group.
let POOLS: Record<GroupType, string[]> | null = null;
function pools(): Record<GroupType, string[]> {
  if (POOLS) return POOLS;
  const html = buildPageHtml("circle-pools", "1");
  const grab = (name: string): string[] => {
    const m = html.match(new RegExp("var " + name + " = (\\[[\\s\\S]*?\\]);"));
    if (!m) return [];
    try { return (new Function("return " + m[1])() as string[]).filter((q) => typeof q === "string"); } catch { return []; }
  };
  const solo = /\b(I|I'd|I'm|I've|I'll|me|my|mine|myself)\b/;
  const keep = (a: string[]) => a.filter((q) => !solo.test(q));
  POOLS = {
    friends: keep(grab("QUESTIONS_FRIEND")),
    family: keep(grab("QUESTIONS_FAMILY")),
    thruple: keep(grab("QUESTIONS_SIGNIFICANT_OTHER_V3")),
  };
  for (const k of Object.keys(POOLS) as GroupType[]) {
    if (!POOLS[k].length) POOLS[k] = ["What made you smile today, even for a second?"];
  }
  return POOLS;
}
// Day 1 of a group gets question 1.
export function questionFor(g: Group, key: string) {
  const pool = pools()[g.groupType] || pools().friends;
  const n = Math.max(0, Math.floor((keyMs(key) - keyMs(dayKeyIn(g.tz, new Date(g.createdAt)))) / DAY_MS));
  return pool[n % pool.length];
}

function originOf(req: Request, url: URL) {
  const proto = (req.headers.get("x-forwarded-proto") || "").split(",")[0].trim() || url.protocol.replace(":", "");
  return proto + "://" + url.host;
}
function inviteUrl(req: Request, url: URL, g: Group) {
  const t = mode() === "test" ? "?t=" + encodeURIComponent(testSecret()) : "";
  return originOf(req, url) + "/c/" + g.id + "/j/" + g.invite.token + t;
}

async function checkPlace(location: string): Promise<{ location: string; tz: string | null }> {
  if (!location) throw new HttpErr(400, "Add your city, so the group sees your time and weather.", { field: "location" });
  const blocked = await isBlockedLocation(location).catch(() => "");
  if (blocked) throw new HttpErr(400, "Vicini isn't available there yet.", { field: "location" });
  const cityOk = await isCityLevelLocation(location).catch(() => true);
  if (!cityOk) throw new HttpErr(400, "Please add your city, not just the country or region.", { field: "location" });
  const info = await resolveLocationInfo(location).catch(() => ({ tz: null, language: null, corrected: null } as any));
  return { location: info.corrected || location, tz: info.tz || null };
}

async function auth(req: Request, g: Group): Promise<Member> {
  const h = req.headers.get("x-circle-key") || "";
  const [mid, secret] = h.split(":");
  const m = mid && g.members[mid];
  if (!m || !secret || ![m.keyHash, ...(m.moreKeys || [])].includes(await sha(secret))) throw new HttpErr(403, "You're not in this group any more.", { gone: true });
  return m;
}

// Apple's reading picks the sky, so the little icon follows it too (the
// number next to it, `code`, always comes from the other service).
const CODE_OF: Record<string, number> = { clear: 0, cloudy: 3, fog: 45, rain: 61, snow: 71, storm: 95 };
type CardWeather = { temp: number; unit: "F" | "C"; code: number; isDay: boolean; phase: string; sky: { top: string; bottom: string; glow: string; scrim: number; phase: string } | null };
// A slow or failed lookup keeps the last sky for that city instead of a blank one.
const lastWeather = new Map<string, { at: number; w: CardWeather }>();
const KEEP_WEATHER = 2 * 3600000;
/** `late`: still on its way, so the phone asks again in a few seconds. */
async function weatherOf(location: string): Promise<{ w: CardWeather | null; late: boolean }> {
  const LATE = Symbol("late");
  const got = await Promise.race([freshWeather(location), new Promise<typeof LATE>((r) => setTimeout(() => r(LATE), 2500))]);
  if (got && got !== LATE) return { w: got as CardWeather, late: false };
  const was = lastWeather.get(location), w = was && Date.now() - was.at < KEEP_WEATHER ? was.w : null;
  return { w, late: got === LATE && !w };
}
async function freshWeather(location: string): Promise<CardWeather | null> {
  try {
    const w = await currentWeather(location);
    if (!w) return null;
    // The live sky where that member is, the same colors Nearune paints:
    // two-stop gradient, glow, and the navy scrim that keeps white text
    // readable on bright skies (see weather.ts).
    const t = w.theme;
    const sky = t ? { top: t.sky[0], bottom: t.sky[1], glow: t.glow, scrim: t.scrim || 0, phase: w.phase } : null;
    const code = w.source === "apple" ? CODE_OF[String(t?.key || "").split("-")[0]] ?? w.code : w.code;
    const out: CardWeather = { temp: w.temp, unit: w.unit, code, isDay: w.isDay, phase: w.phase, sky };
    if (lastWeather.size > 2000) lastWeather.clear();
    lastWeather.set(location, { at: Date.now(), w: out });
    return out;
  } catch { return null; }
}

// ---- group pass ---------------------------------------------------------

// While a group is paused its day stays on the last covered day, so the
// last question and its answers stay on screen.
function activeDay(g: Group): string {
  return isPaused(g) ? dayKeyIn(g.tz, new Date(Math.max(Date.parse(g.createdAt), coveredUntil(g) - 1))) : dayKeyIn(g.tz);
}

/** The day on screen: today, or the last covered day while paused. */
export function currentDay(g: Group): string { return activeDay(g); }

function passView(g: Group, me: Member) {
  if (!billingOn(g)) return null;
  const paused = isPaused(g);
  const s = paused ? currentSpin(g) : null;
  const h = paused ? activeHold(g) : null;
  const last = lastPayment(g);
  return {
    paused, until: new Date(coveredUntil(g)).toISOString(), trial: !g.billing?.paidUntil,
    product: PASS_PRODUCT, customer: customerId(g.id, me.id),
    among: s ? s.among.filter((m) => g.members[m]) : eligible(g),
    spin: s ? { mid: s.mid, name: g.members[s.mid].name, at: s.at, backupAt: new Date(backupOpensAt(s, g.id)).toISOString() } : null,
    canPay: canPay(g, me.id),
    // Someone has the payment screen open, or a payment is waiting for approval.
    paying: h ? { mid: h.mid, name: g.members[h.mid].name, pending: !!h.pending } : null,
    demo: isDueGroup(g.id),
    lastPaid: last ? { name: last.name, at: last.at } : null,
  };
}

// Each store purchase counts once, for one group. RevenueCat can move a
// purchase to another customer on the same phone, so this is checked across
// all groups, not only inside one.
const LEDGER = "circle/pass-ledger.json";
let ledgerChain: Promise<unknown> = Promise.resolve();
/** One at a time. The file is saved when fn returns true as its second value. */
function ledger<T>(fn: (all: Record<string, string>) => [T, boolean]): Promise<T> {
  const next = ledgerChain.catch(() => {}).then(async () => {
    const raw = await readSideFile(LEDGER);
    const all: Record<string, string> = raw ? JSON.parse(raw) : {};
    const [out, save] = fn(all);
    if (save) await writeSideFile(LEDGER, JSON.stringify(all));
    return out;
  });
  ledgerChain = next;
  return next;
}
const claim = (txn: string, gid: string) => ledger<boolean>((all) => {
  if (all[txn]) return [all[txn] === gid, false];
  all[txn] = gid;
  return [true, true];
});

/** The store gave a payment back. Found by the store's own number: RevenueCat may have moved it to another customer since. */
async function refundPass(ev: any): Promise<void> {
  const txns = [ev.transaction_id, ev.original_transaction_id].filter(Boolean).map(String);
  const home = await ledger<string | null>((all) => [txns.map((t) => all[t]).find(Boolean) || null, false]);
  const ours = home || String(ev.product_id || "").split(":")[0] === PASS_PRODUCT;
  if (!ours) return;
  const bought = Number(ev.purchased_at_ms) || 0;
  const people = [ev.app_user_id, ev.original_app_user_id, ...(Array.isArray(ev.aliases) ? ev.aliases : [])].map(parseCustomer).filter((x) => !!x);
  for (const gid of new Set(home ? [home] : people.map((x) => x!.gid))) {
    const g = await loadGroup(gid);
    if (!g || g.deleted) continue;
    const byNumber = (p: { txn: string }) => txns.includes(p.txn);
    // The same purchase under another number: same buyer, same second.
    const byTime = (p: { mid: string; boughtAt?: string }) => !home && !!bought && !!p.boughtAt && Math.abs(Date.parse(p.boughtAt) - bought) < 1000 && people.some((x) => x!.gid === gid && x!.mid === p.mid);
    const known = (g.billing?.payments || []).some((p) => byNumber(p) || byTime(p));
    if (!known) continue;
    const done = await mutate(gid, (g) => refundPayment(g, (p) => byNumber(p) || byTime(p)));
    console.log("[circle] pass refunded id=" + gid + (done ? " until=" + (g.billing?.paidUntil || "free month") : " (already taken off)"));
    return;
  }
  // Refunded before it was ever counted: make sure it never is.
  await ledger<null>((all) => { let save = false; for (const t of txns) if (!all[t]) { all[t] = "refunded"; save = true; } return [null, save]; });
  console.log("[circle] a refund matched no counted payment");
}

/** Asks RevenueCat what this member bought for this group and adds anything new. */
async function syncPasses(gid: string, mid: string): Promise<number> {
  const passes = await confirmedPasses(gid, mid);
  const g = await loadGroup(gid);
  if (!g || g.deleted) return 0;
  const fresh = passes.filter((p) => !g.billing?.payments.some((x) => x.txn === p.txn));
  if (!fresh.length) return 0;
  return mutate(gid, async (g) => {
    let added = 0;
    for (const p of fresh) {
      if (!(await claim(p.txn, gid))) continue;
      if (applyPayment(g, { ...p, mid, name: g.members[mid]?.name || "Someone" })) added++;
    }
    if (added) console.log("[circle] paid id=" + gid + " passes=" + added + " until=" + g.billing?.paidUntil);
    return added;
  });
}

async function viewOf(req: Request, url: URL, g: Group, me: Member) {
  const key = activeDay(g);
  const today = g.answers[key] || {};
  const iAnswered = !!today[me.id];
  const [cards, connect] = await Promise.all([Promise.all(g.order.map((mid) => connectedCard(g, g.members[mid], me))), connectView(g, me)]);
  // The sky where each person is now: someone traveling has the sky of that city, like their clock.
  const weathers = await Promise.all(g.order.map((mid, i) => weatherOf(cards[i]?.travel?.location || g.members[mid].location)));
  const members = g.order.map((mid, i) => {
    const m = g.members[mid];
    return { id: m.id, name: m.name, location: m.location, tz: m.tz, joinedAt: m.joinedAt, answered: !!today[mid], isCreator: mid === g.createdBy, weather: weathers[i].w, hasVoice: !!m.voice && !isBlocked(me, mid), nearune: cards[i], ...shareView(m, me) };
  });
  const full = g.order.length >= g.maxPeople;
  const lang = me.lang || "en", game = gameView(g, me.id), question = questionFor(g, key);
  // Everyone's answers only once you've answered yourself.
  const shown = iAnswered ? g.order.filter((mid) => today[mid] && !isBlocked(me, mid)).map((mid) => ({ mid, name: g.members[mid].name, text: today[mid].text, at: today[mid].at })) : null;
  const langOf = (mid: string) => g.members[mid]?.lang || "en";
  const [com, loc, caps, notes] = await Promise.all([
    iAnswered ? commentsView(g, me, key) : null,
    localize(lang, question, shown, langOf, me.id, game && game.open ? game.questions : null),
    localizeSaid(lang, members.map((m) => ({ mid: m.id, text: m.photoCaption })), langOf, me.id),
    localizeSaid(lang, members.map((m) => ({ mid: m.id, text: m.link?.note })), langOf, me.id),
  ]);
  return {
    id: g.id, name: g.name, groupType: g.groupType, max: g.maxPeople, count: g.order.length,
    me: me.id, isCreator: me.id === g.createdBy,
    invite: full ? null : inviteUrl(req, url, g),
    dayKey: key, lang, question: loc.question, questionEn: question, pending: loc.pending || caps.pending || notes.pending || !!com?.pending || weathers.some((x) => x.late),
    members: members.map((m, i) => ({ ...m, photoCaptionTr: caps.trs[i], linkNoteTr: notes.trs[i] })),
    pass: passView(g, me), freeUntil: freeUntil(g),
    game: game && game.open && loc.game ? { ...game, questions: loc.game } : game,
    voiceGame: voiceGameView(g, me.id, demoMembers(g), isPaused(g) || g.order.some((mid) => isBlocked(me, mid))),
    answeredCount: Object.keys(today).filter((mid) => g.members[mid]).length,
    myAnswer: iAnswered ? today[me.id].text : null,
    answers: loc.answers && loc.answers.map((a) => ({ ...a, comments: com?.by[a.mid] || [] })),
    days: daysView(g, key),
    // A reviewer always gets the photo invitation, whatever the day.
    turn: demoMembers(g).length && !demoMembers(g).includes(me.id) ? { today: me.id, next: g.order[0] } : turnOf(g, key),
    connect,
    // This person's turn to load the puzzle picture.
    puzzleTurn: !isPaused(g) && !g.puzzle?.current && g.puzzle?.loader?.mid === me.id,
  };
}

// Leaving or being removed deletes the person's name, city and answers.
function dropMember(g: Group, mid: string) {
  leaveTurn(g, mid, dayOf(g));
  forgetNhie(g, mid);
  forgetComments(g, mid);
  delete g.members[mid];
  g.order = g.order.filter((x) => x !== mid);
  for (const day of Object.keys(g.answers)) delete g.answers[day][mid];
  for (const p of g.billing?.payments || []) if (p.mid === mid) p.name = "a past member";
  forgetCount(g, mid);
  // Their game picks and points go too; whoever is left starts a fresh show.
  if (g.game) g.game = { open: g.game.open, totals: {}, starred: [], deck: g.game.deck };
  delete g.voiceGame;
  forgetMember(g, mid);
}
/** Out of the group, with everything they shared. */
async function removeMember(g: Group, mid: string) {
  const { voice, nearune } = g.members[mid];
  dropMember(g, mid);
  await deleteMemberFiles(g.id, mid, forgetPuzzle(g, mid));
  await dropVoice(voice);
  await dropConnection(nearune).catch((e) => console.error("[circle] disconnect failed id=" + g.id + " " + (e && e.message)));
}

/** The last person left. Only past payments and reports stay; the id, so old links say it's gone. */
function eraseGroup(g: Group) {
  const keep = { id: g.id, kind: g.kind, createdAt: g.createdAt, billing: g.billing, reports: g.reports };
  for (const k of Object.keys(g)) delete (g as any)[k];
  Object.assign(g, keep, { name: "", members: {}, order: [], answers: {}, deleted: true });
}

// ---- demo groups for the store reviewers --------------------------------
//
// VICINI_DEMO_GROUPS = "<group id>:<how many sample members>", comma separated.
// The sample members (the first ones in the group) answer every day and play
// the game by themselves, and a full group makes room for the next reviewer,
// so one person can see everything on any day.
export function demoMembers(g: Group): string[] {
  for (const x of (process.env.VICINI_DEMO_GROUPS || "").split(",")) {
    const [gid, n] = x.trim().split(":");
    if (gid === g.id) return g.order.slice(0, Math.max(0, Math.min(5, Number(n) || 0)));
  }
  return [];
}
const SAMPLE = ["Ooh, good one. I'd say a slow Sunday with all of you.", "I have to think about it, but probably my grandmother's kitchen.", "Easy: anything that makes the two of you laugh.", "Honestly? A long walk and no phone."];
/** Keeps the game (and a demo group's sample members) up to date. Returns true if anything changed. */
function tidy(g: Group): boolean {
  if (isPaused(g)) return false;
  let changed = false;
  const demo = demoMembers(g), key = dayKeyIn(g.tz);
  demo.forEach((m, i) => {
    g.answers[key] = g.answers[key] || {};
    if (!g.answers[key][m]) { g.answers[key][m] = { text: SAMPLE[i % SAMPLE.length], at: new Date().toISOString() }; changed = true; }
  });
  if (demo.length && demoTick(g, demo)) changed = true;
  const known = g.days?.length;
  if (markDay(g, key) || g.days!.length !== known) changed = true;
  if (ensureRound(g)) changed = true;
  if (ensureVoiceDay(g, key, demo)) changed = true;
  if (ensureLoader(g)) changed = true;
  const r = g.game?.round;
  if (r && curtainOpen(g)) for (const m of demo) if (!r.picks[m] && play(g, m, r.n, Array.from({ length: PER_ROUND }, () => crypto.getRandomValues(new Uint8Array(1))[0] % 4))) changed = true;
  return changed;
}
async function freshen(id: string): Promise<void> {
  const g = await loadGroup(id);
  // Try on a copy first, so an ordinary refresh never writes to storage.
  if (g && !g.deleted && tidy(structuredClone(g))) await mutate(id, (g) => { tidy(g); });
}

// ---- started from a Nearune room (src/vicini-link.ts) ------------------

const OPEN_DAYS = 7;

export async function startGroup(b: { groupType: GroupType; groupName: string; name: string; location: string; lang?: string }): Promise<{ gid: string; mid: string }> {
  const place = await checkPlace(clean(b.location, 80));
  const mid = randId(8), now = new Date().toISOString();
  const g: Group = {
    id: randId(10), kind: "group", name: clean(b.groupName, 40), groupType: b.groupType, maxPeople: MAX_BY_TYPE[b.groupType],
    createdAt: now, createdBy: mid, tz: place.tz,
    invite: { token: randId(16), at: now },
    // No key yet: it's made when they open the group from their room.
    members: { [mid]: { id: mid, name: clean(b.name, 40), location: place.location, tz: place.tz, keyHash: "", joinedAt: now, lang: cleanLang(b.lang) || undefined } },
    order: [mid], answers: {},
  };
  await createGroup(g);
  console.log("[circle] created id=" + g.id + " type=" + g.groupType + " from=nearune");
  groupNews(g, "created", b.name);
  return { gid: g.id, mid };
}

export async function addMember(gid: string, b: { name: string; location: string; lang?: string }): Promise<string | null> {
  const place = await checkPlace(clean(b.location, 80));
  return mutate(gid, (g) => {
    if (g.order.length >= g.maxPeople) return null;
    const mid = randId(8);
    g.members[mid] = { id: mid, name: clean(b.name, 40), location: place.location, tz: place.tz, keyHash: "", joinedAt: new Date().toISOString(), lang: cleanLang(b.lang) || undefined };
    settleTurn(g, dayOf(g));
    startCount(g, mid);
    g.order.push(mid);
    groupNews(g, "joined", b.name);
    return mid;
  }).then((mid) => { if (mid) announceJoin(gid, mid); return mid; });
}

export async function groupSummary(gid: string) {
  const g = await loadGroup(gid);
  if (!g || g.deleted) return null;
  return { name: g.name, groupType: g.groupType, count: g.order.length, max: g.maxPeople, mids: [...g.order], connections: g.order.map((m) => g.members[m]?.nearune?.id).filter(Boolean) as string[], invitePath: "/c/" + g.id + "/j/" + g.invite.token };
}

/** A link that opens the group as this member, good for a week. */
export async function openPath(gid: string, mid: string): Promise<string> {
  const ok = (m?: Member) => !!m?.open && Date.now() - Date.parse(m.open.at) < (OPEN_DAYS - 1) * 86400000;
  const g = await loadGroup(gid);
  let code = g && ok(g.members[mid]) ? g.members[mid].open!.code : "";
  if (!code) code = await mutate(gid, (g) => {
    const m = g.members[mid];
    if (!m) throw new HttpErr(404, "Not in this group.");
    if (!ok(m)) m.open = { code: randId(16), at: new Date().toISOString() };
    return m.open!.code;
  });
  return "/c/" + gid + "/k/" + code;
}

const json = (body: any, status = 200, extraHeaders: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extraHeaders } });

async function body(req: Request): Promise<any> {
  try { return await req.json(); } catch { return {}; }
}

// ---- requests ----------------------------------------------------------

// Handled in their own files; the member's key is checked first.
const FEATURE_ACTIONS = ["local", "push", MEDIA_ACTIONS, PUZZLE_ACTIONS, NHIE_ACTIONS, VOICE_ACTIONS, COMMENT_ACTIONS, CONNECT_ACTIONS].join("|");
const FEATURES = new RegExp("^(" + FEATURE_ACTIONS + ")$");
const ACTIONS = new RegExp("^(state|preview|join|answer|leave|remove|newlink|spin|hold|paid|open|game|lang|" + FEATURE_ACTIONS + ")$");
const PAGE_RE = /^\/(circle\/?|vicini\/?|c\/[a-z0-9]{10}(\/[jk]\/[a-z0-9]{16})?\/?)$/;

export async function handleCircle(req: Request, url: URL): Promise<Response | null> {
  const p = url.pathname;
  // Support, privacy and terms are always open: the stores check these links.
  const legal = req.method === "GET" || req.method === "HEAD" ? circleLegalPage(p) : null;
  if (legal) return new Response(legal, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
  // The three rings, and the card a chat shows for an invite link.
  if (p === "/vicini/icon.png" && req.method === "GET" && mode() !== "off") return circleIcon();
  const isPage = PAGE_RE.test(p);
  const isApi = p.startsWith("/circle/api/");
  const card = p.match(/^\/circle\/card(?:\/([a-z0-9]{10})\/([a-z0-9]{16}))?\.png$/);
  if (card && req.method === "GET" && mode() !== "off") {
    const g = card[1] ? await loadGroup(card[1]).catch(() => null) : null;
    return circleCard(g && !g.deleted && g.invite.token === card[2] ? { name: g.name, from: g.members[g.createdBy]?.name || "" } : null);
  }
  if (!isPage && !isApi) return null;

  const gt = gate(req, url);
  if (!gt.allowed) return new Response("Not found", { status: 404 });
  const cookieHeaders: Record<string, string> = gt.setCookie
    ? { "set-cookie": "circle_t=" + encodeURIComponent(testSecret()) + "; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax" }
    : {};

  if (isPage && req.method === "GET") {
    const [, , gid, kind, token] = p.split("/"), g = kind === "j" ? await loadGroup(gid).catch(() => null) : null;
    const inv = g && !g.deleted && g.invite.token === token ? g : null;
    return new Response(buildCirclePageHtml(linkPreview(originOf(req, url), inv ? { id: inv.id, token, name: inv.name, from: inv.members[inv.createdBy]?.name || "" } : null)), {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow", ...cookieHeaders },
    });
  }

  try {
    // Admin tool: wipe test groups the same way the last person leaving does (names, answers,
    // photos, voices and Nearune links gone; past payments and reports kept, and old links say
    // the group is gone). Needs the x-cron-secret header. Body: { ids: [...], confirm: true };
    // without confirm it only lists what it would do. Never the store reviewers' demo groups.
    if (p === "/circle/api/admin/erase" && req.method === "POST") {
      const secret = process.env.CRON_SECRET;
      if (!secret || (req.headers.get("x-cron-secret") || "") !== secret) return json({ error: "forbidden" }, 403);
      const b = await body(req);
      const ids: string[] = Array.isArray(b.ids) ? b.ids.filter((x: any) => typeof x === "string" && ID_RE.test(x)).slice(0, 50) : [];
      const keep = new Set([...(process.env.VICINI_DEMO_GROUPS || "").split(",").map((x) => x.trim().split(":")[0]),
        ...(process.env.VICINI_DUE_GROUPS || "").split(",").map((x) => x.trim())].filter(Boolean));
      const groups: any[] = [];
      for (const id of ids) {
        const g = await loadGroup(id);
        if (!g || g.deleted) { groups.push({ id, status: "not found" }); continue; }
        const info = { id, name: g.name, type: g.groupType, people: g.order.length, started: g.createdAt, payments: g.billing?.payments?.length || 0 };
        if (keep.has(id)) { groups.push({ ...info, status: "kept: store reviewers' demo group" }); continue; }
        if (b.confirm !== true) { groups.push({ ...info, status: "would erase" }); continue; }
        await mutate(id, async (gg) => { for (const mid of [...gg.order]) await removeMember(gg, mid); eraseGroup(gg); });
        console.log("[circle] admin erased id=" + id);
        groups.push({ ...info, status: "erased" });
      }
      return json({ ok: true, confirm: b.confirm === true, groups });
    }

    // Cities matching what's typed so far, for Start a group and the join screen.
    if (p === "/circle/api/places" && req.method === "GET") return json(await circlePlaces(url.searchParams.get("q") || ""), 200, cookieHeaders);

    // Create a group: POST /circle/api/create
    if (p === "/circle/api/create" && req.method === "POST") {
      const b = await body(req);
      const groupType: GroupType = ["friends", "family", "thruple"].includes(b.groupType) ? b.groupType : "friends";
      const name = clean(b.groupName, 40);
      const memberName = clean(b.memberName, 40);
      if (!name) throw new HttpErr(400, "Give your group a name.", { field: "groupName" });
      if (!memberName) throw new HttpErr(400, "Add the name your group calls you.", { field: "memberName" });
      const place = await checkPlace(clean(b.location, 80));
      const mid = randId(8);
      const secret = randId(24);
      const now = new Date().toISOString();
      const g: Group = {
        id: randId(10), kind: "group", name, groupType, maxPeople: MAX_BY_TYPE[groupType],
        createdAt: now, createdBy: mid, tz: place.tz,
        invite: { token: randId(16), at: now },
        members: { [mid]: { id: mid, name: memberName, location: place.location, tz: place.tz, keyHash: await sha(secret), joinedAt: now, lang: cleanLang(b.lang) || undefined } },
        order: [mid], answers: {},
      };
      await createGroup(g);
      console.log("[circle] created id=" + g.id + " type=" + groupType + " max=" + g.maxPeople);
      groupNews(g, "created", memberName);
      return json({ id: g.id, mid, secret, name: g.name }, 200, cookieHeaders);
    }

    // RevenueCat's webhook, for a purchase whose phone went offline before it
    // could tell us. It's only a nudge: the purchase is looked up again.
    if (p === "/circle/api/pass-webhook" && req.method === "POST") {
      const want = (process.env.VICINI_REVENUECAT_WEBHOOK || "").trim();
      if (!want || (await sha(req.headers.get("authorization") || "")) !== (await sha(want))) throw new HttpErr(401, "Not allowed");
      const ev = (await body(req)).event || {};
      const who = parseCustomer(ev.app_user_id);
      if (who && ev.type === "NON_RENEWING_PURCHASE") await syncPasses(who.gid, who.mid);
      // For a one-time purchase RevenueCat says "cancellation" when it was refunded.
      else if (ev.type === "CANCELLATION" && ev.cancel_reason !== "UNSUBSCRIBE") await refundPass(ev);
      return json({ ok: true });
    }

    // Everything else: /circle/api/g/<id>/<action>
    const m = p.match(/^\/circle\/api\/g\/([a-z0-9]{10})\/([a-z-]+)$/);
    if (!m || !ACTIONS.test(m[2])) throw new HttpErr(404, "Not found");
    const [, id, action] = m;

    if (action === "preview" && req.method === "GET") {
      const g = await loadGroup(id);
      if (!g || g.deleted) throw new HttpErr(404, "This group doesn't exist any more.");
      const tok = url.searchParams.get("token") || "";
      if (tok !== g.invite.token) throw new HttpErr(410, "This invite link was replaced. Ask for a new one.", { expired: true });
      const creator = g.members[g.createdBy];
      return json({ name: g.name, groupType: g.groupType, count: g.order.length, max: g.maxPeople, full: g.order.length >= g.maxPeople && !demoMembers(g).length, from: creator ? creator.name : "", freeUntil: freeUntil(g), members: g.order.map((x) => g.members[x].name) });
    }

    // Opened from a Nearune room: this device gets its own key as that member.
    if (action === "open" && req.method === "POST") {
      const code = String((await body(req)).code || "");
      const secret = randId(24), hash = await sha(secret);
      const out = await mutate(id, (g) => {
        const m = code.length === 16 ? Object.values(g.members).find((x) => x.open?.code === code && Date.now() - Date.parse(x.open.at) < OPEN_DAYS * 86400000) : undefined;
        if (!m) throw new HttpErr(410, "This link has expired. Open the group from your Nearune room again.", { expired: true });
        m.moreKeys = [...(m.moreKeys || []), hash].slice(-6);
        return { mid: m.id, name: g.name, groupType: g.groupType, lang: m.lang || null };
      });
      return json({ id, secret, ...out }, 200, cookieHeaders);
    }

    if (action === "join" && req.method === "POST") {
      const b = await body(req);
      const memberName = clean(b.memberName, 40);
      if (!memberName) throw new HttpErr(400, "Add the name your group calls you.", { field: "memberName" });
      const place = await checkPlace(clean(b.location, 80));
      const secret = randId(24);
      const keyHash = await sha(secret);
      const out = await mutate(id, async (g) => {
        if (String(b.token || "") !== g.invite.token) throw new HttpErr(410, "This invite link was replaced. Ask for a new one.", { expired: true });
        // A full demo group makes room: the last reviewer steps out.
        const demo = demoMembers(g);
        if (demo.length && g.order.length >= g.maxPeople) await removeMember(g, g.order.filter((x) => !demo.includes(x))[0]);
        if (g.order.length >= g.maxPeople) throw new HttpErr(409, "This group is full (" + g.maxPeople + " of " + g.maxPeople + ").", { full: true });
        const mid = randId(8);
        g.members[mid] = { id: mid, name: memberName, location: place.location, tz: place.tz, keyHash, joinedAt: new Date().toISOString(), lang: cleanLang(b.lang) || undefined };
        settleTurn(g, dayOf(g));
        startCount(g, mid);
        g.order.push(mid);
        groupNews(g, "joined", memberName);
        return { mid, count: g.order.length, max: g.maxPeople, name: g.name };
      });
      console.log("[circle] joined id=" + id + " now " + out.count + "/" + out.max);
      announceJoin(id, out.mid);
      return json({ id, mid: out.mid, secret, name: out.name }, 200, cookieHeaders);
    }

    const g0 = await loadGroup(id);
    if (!g0 || g0.deleted) throw new HttpErr(404, "This group doesn't exist any more.", { gone: true });

    if (action === "state" && req.method === "GET") {
      await auth(req, g0);
      await freshen(id);
      const g = (await loadGroup(id)) as Group;
      return json(await viewOf(req, url, g, await auth(req, g)));
    }

    // Local page, notifications, photos, videos, links, report, block, puzzle,
    // Never Have I Ever, voice, comments and a connected Nearune.
    if (FEATURES.test(action)) {
      await auth(req, g0);
      if (demoMembers(g0).length) await freshen(id);
      const now = (await loadGroup(id)) as Group, me = await auth(req, now);
      const c: Ctx = {
        id, action, req, url, g: now, me, paused: isPaused(now), origin: originOf(req, url),
        change: (fn) => mutate(id, async (g) => {
          const out = await fn(g, await auth(req, g));
          if (demoMembers(g).length) tidy(g); // the sample members answer right away
          return out;
        }),
      };
      const out = (await localAction(c)) || (await notifyAction(c)) || (await mediaAction(c)) || (await puzzleAction(c)) ||
        (await nhieAction(c)) || (await voiceAction(c)) || (await commentAction(c)) || (await connectAction(c));
      if (out instanceof Response) return out;
      if (!out) throw new HttpErr(405, "Not allowed");
      const g = (await loadGroup(id)) as Group;
      return json(await viewOf(req, url, g, await auth(req, g)));
    }

    if (action === "answer" && req.method === "POST") {
      const b = await body(req);
      const text = String(b.text || "").trim().slice(0, 1000);
      if (!text) throw new HttpErr(400, "Write your answer first.");
      const completed = await mutate(id, async (g) => {
        const me = await auth(req, g);
        if (isPaused(g)) throw new HttpErr(402, "The group is paused until someone pays for this month's group pass.", { paused: true });
        const key = dayKeyIn(g.tz);
        g.answers[key] = g.answers[key] || {};
        g.answers[key][me.id] = { text, at: new Date().toISOString() };
        // Keep 60 days of answers.
        const keys = Object.keys(g.answers).sort();
        while (keys.length > 60) delete g.answers[keys.shift() as string];
        trimComments(g);
        const was = !!g.days?.includes(key);
        tidy(g);
        return !was && !!g.days?.includes(key);
      });
      const g = (await loadGroup(id)) as Group;
      const me = await auth(req, g);
      afterAnswer(g, me.id, completed);
      const v = await viewOf(req, url, g, me);
      console.log("[circle] answered id=" + id + " " + v.answeredCount + "/" + v.count);
      return json(v);
    }

    if (action === "lang" && req.method === "POST") {
      const lang = cleanLang((await body(req)).lang);
      if (!lang) throw new HttpErr(400, "We don't have that language yet.");
      await mutate(id, async (g) => { (await auth(req, g)).lang = lang; });
      const g = (await loadGroup(id)) as Group;
      return json(await viewOf(req, url, g, await auth(req, g)));
    }

    // The Thruple game show: send your five picks, or deal the next round.
    if (action === "game" && req.method === "POST") {
      const b = await body(req);
      const out = await mutate(id, async (g) => {
        const me = await auth(req, g);
        if (isPaused(g)) throw new HttpErr(402, "The group is paused until someone pays for this month's group pass.", { paused: true });
        if (!curtainOpen(g)) throw new HttpErr(409, "The curtain isn't open yet.");
        const n = Number(b.round);
        if (b.next === true) nextRound(g, n);
        else if (!validPicks(b.picks)) throw new HttpErr(400, "Pick an answer for all five.");
        else play(g, me.id, n, b.picks);
        tidy(g);
        return g.game?.round ? g.game.round.n + " " + Object.keys(g.game.round.picks).length + "/3" : "";
      });
      console.log("[circle] game id=" + id + " round " + out);
      const g = (await loadGroup(id)) as Group;
      return json(await viewOf(req, url, g, await auth(req, g)));
    }

    // The sky spin: the first tap decides, everyone else gets the same result.
    if (action === "spin" && req.method === "POST") {
      const out = await mutate(id, async (g) => {
        await auth(req, g);
        if (!isPaused(g)) return null;
        return spin(g);
      });
      if (out) console.log("[circle] spin id=" + id);
      const g = (await loadGroup(id)) as Group;
      return json(await viewOf(req, url, g, await auth(req, g)));
    }

    // Before the store opens: one person at a time, so a month is never paid
    // twice. {off} gives it back, {pending} keeps it while a payment waits for
    // approval.
    if (action === "hold" && req.method === "POST") {
      const b = await body(req), me = await auth(req, g0);
      if (b.off !== true && b.pending !== true) {
        // Money already taken but not counted yet is counted now, instead of
        // selling the month again: mine, and whoever had the screen before me.
        try { for (const mid of new Set([me.id, g0.billing?.hold?.mid || me.id])) await syncPasses(id, mid); } catch (e: any) {
          console.log("[circle] hold check failed id=" + id + " " + (e && e.message));
          throw new HttpErr(503, "Couldn't reach the store just now. Nothing was charged. Try again in a minute.");
        }
      }
      const held = await mutate(id, async (g) => {
        const me = await auth(req, g);
        if (b.off === true) { dropHold(g, me.id); return false; }
        if (b.pending === true) { holdPending(g, me.id); return false; }
        return takeHold(g, me.id);
      });
      const g = (await loadGroup(id)) as Group;
      return json({ ...(await viewOf(req, url, g, await auth(req, g))), held });
    }

    // The app calls this after a purchase; nothing is taken on its word.
    if (action === "paid" && req.method === "POST") {
      const me = await auth(req, g0);
      let added = 0;
      try { added = await syncPasses(id, me.id); } catch (e: any) {
        console.log("[circle] pass check failed id=" + id + " " + (e && e.message));
        throw new HttpErr(503, "Couldn't check the payment just now. You won't be charged twice. Try again in a minute.");
      }
      const g = (await loadGroup(id)) as Group;
      return json({ ...(await viewOf(req, url, g, await auth(req, g))), added });
    }

    if (action === "leave" && req.method === "POST") {
      await mutate(id, async (g) => {
        const me = await auth(req, g);
        await removeMember(g, me.id);
        if (!g.order.length) eraseGroup(g);
        else if (g.createdBy === me.id) g.createdBy = g.order[0];
      });
      console.log("[circle] left id=" + id);
      return json({ ok: true });
    }

    if (action === "remove" && req.method === "POST") {
      const b = await body(req);
      await mutate(id, async (g) => {
        const me = await auth(req, g);
        if (me.id !== g.createdBy) throw new HttpErr(403, "Only the person who started the group can remove someone.");
        const who = String(b.mid || "");
        if (!g.members[who] || who === me.id) throw new HttpErr(400, "That person isn't in the group.");
        await removeMember(g, who);
      });
      console.log("[circle] removed id=" + id);
      const g = (await loadGroup(id)) as Group;
      return json(await viewOf(req, url, g, await auth(req, g)));
    }

    if (action === "newlink" && req.method === "POST") {
      await mutate(id, async (g) => {
        const me = await auth(req, g);
        if (me.id !== g.createdBy) throw new HttpErr(403, "Only the person who started the group can replace the link.");
        g.invite = { token: randId(16), at: new Date().toISOString() };
      });
      const g = (await loadGroup(id)) as Group;
      return json(await viewOf(req, url, g, await auth(req, g)));
    }

    throw new HttpErr(405, "Not allowed");
  } catch (e: any) {
    if (e instanceof HttpErr) return json({ error: e.message, ...e.extra }, e.status);
    console.log("[circle] error " + (e && e.message));
    return json({ error: "Something went wrong. Try again." }, 500);
  }
}
