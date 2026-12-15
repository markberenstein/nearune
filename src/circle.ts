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

export type GroupType = "friends" | "family" | "thruple";

type Member = {
  id: string;
  name: string;
  location: string;
  tz: string | null;
  keyHash: string;
  joinedAt: string;
};

type Group = {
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
  try {
    const raw = await readSideFile(sideKey(id));
    if (raw) g = JSON.parse(raw);
  } catch (e) { g = null; }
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
async function createGroup(g: Group) {
  cache.set(g.id, g);
  await writeSideFile(sideKey(g.id), JSON.stringify(g));
}

class HttpErr extends Error { constructor(public status: number, msg: string, public extra: any = {}) { super(msg); } }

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
function questionFor(g: Group, key: string) {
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
  if (!m || !secret || (await sha(secret)) !== m.keyHash) throw new HttpErr(403, "You're not in this group any more.", { gone: true });
  return m;
}

async function weatherOf(location: string) {
  try {
    const w = await Promise.race([currentWeather(location), new Promise<null>((r) => setTimeout(() => r(null), 2500))]);
    if (!w) return null;
    // The live sky where that member is, the same colors Nearune paints:
    // two-stop gradient, glow, and the navy scrim that keeps white text
    // readable on bright skies (see weather.ts).
    const t = w.theme;
    const sky = t ? { top: t.sky[0], bottom: t.sky[1], glow: t.glow, scrim: t.scrim || 0, phase: w.phase } : null;
    return { temp: w.temp, unit: w.unit, code: w.code, isDay: w.isDay, phase: w.phase, sky };
  } catch { return null; }
}

async function viewOf(req: Request, url: URL, g: Group, me: Member) {
  const key = dayKeyIn(g.tz);
  const today = g.answers[key] || {};
  const iAnswered = !!today[me.id];
  const weathers = await Promise.all(g.order.map((mid) => weatherOf(g.members[mid].location)));
  const members = g.order.map((mid, i) => {
    const m = g.members[mid];
    return { id: m.id, name: m.name, location: m.location, tz: m.tz, joinedAt: m.joinedAt, answered: !!today[mid], isCreator: mid === g.createdBy, weather: weathers[i] };
  });
  const full = g.order.length >= g.maxPeople;
  return {
    id: g.id, name: g.name, groupType: g.groupType, max: g.maxPeople, count: g.order.length,
    me: me.id, isCreator: me.id === g.createdBy,
    invite: full ? null : inviteUrl(req, url, g),
    dayKey: key, question: questionFor(g, key),
    members,
    answeredCount: Object.keys(today).filter((mid) => g.members[mid]).length,
    myAnswer: iAnswered ? today[me.id].text : null,
    // Everyone's answers only once you've answered yourself.
    answers: iAnswered ? g.order.filter((mid) => today[mid]).map((mid) => ({ mid, name: g.members[mid].name, text: today[mid].text, at: today[mid].at })) : null,
  };
}

const json = (body: any, status = 200, extraHeaders: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extraHeaders } });

async function body(req: Request): Promise<any> {
  try { return await req.json(); } catch { return {}; }
}

// ---- requests ----------------------------------------------------------

const PAGE_RE = /^\/(circle\/?|vicini\/?|c\/[a-z0-9]{10}(\/j\/[a-z0-9]{16})?\/?)$/;

export async function handleCircle(req: Request, url: URL): Promise<Response | null> {
  const p = url.pathname;
  const isPage = PAGE_RE.test(p);
  const isApi = p.startsWith("/circle/api/");
  if (!isPage && !isApi) return null;

  const gt = gate(req, url);
  if (!gt.allowed) return new Response("Not found", { status: 404 });
  const cookieHeaders: Record<string, string> = gt.setCookie
    ? { "set-cookie": "circle_t=" + encodeURIComponent(testSecret()) + "; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax" }
    : {};

  if (isPage && req.method === "GET") {
    return new Response(buildCirclePageHtml(), {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow", ...cookieHeaders },
    });
  }

  try {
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
        members: { [mid]: { id: mid, name: memberName, location: place.location, tz: place.tz, keyHash: await sha(secret), joinedAt: now } },
        order: [mid], answers: {},
      };
      await createGroup(g);
      console.log("[circle] created id=" + g.id + " type=" + groupType + " max=" + g.maxPeople);
      return json({ id: g.id, mid, secret, name: g.name }, 200, cookieHeaders);
    }

    // Everything else: /circle/api/g/<id>/<action>
    const m = p.match(/^\/circle\/api\/g\/([a-z0-9]{10})\/(state|preview|join|answer|leave|remove|newlink)$/);
    if (!m) throw new HttpErr(404, "Not found");
    const [, id, action] = m;

    if (action === "preview" && req.method === "GET") {
      const g = await loadGroup(id);
      if (!g || g.deleted) throw new HttpErr(404, "This group doesn't exist any more.");
      const tok = url.searchParams.get("token") || "";
      if (tok !== g.invite.token) throw new HttpErr(410, "This invite link was replaced. Ask for a new one.", { expired: true });
      const creator = g.members[g.createdBy];
      return json({ name: g.name, groupType: g.groupType, count: g.order.length, max: g.maxPeople, full: g.order.length >= g.maxPeople, from: creator ? creator.name : "", members: g.order.map((x) => g.members[x].name) });
    }

    if (action === "join" && req.method === "POST") {
      const b = await body(req);
      const memberName = clean(b.memberName, 40);
      if (!memberName) throw new HttpErr(400, "Add the name your group calls you.", { field: "memberName" });
      const place = await checkPlace(clean(b.location, 80));
      const secret = randId(24);
      const keyHash = await sha(secret);
      const out = await mutate(id, (g) => {
        if (String(b.token || "") !== g.invite.token) throw new HttpErr(410, "This invite link was replaced. Ask for a new one.", { expired: true });
        if (g.order.length >= g.maxPeople) throw new HttpErr(409, "This group is full (" + g.maxPeople + " of " + g.maxPeople + ").", { full: true });
        const mid = randId(8);
        g.members[mid] = { id: mid, name: memberName, location: place.location, tz: place.tz, keyHash, joinedAt: new Date().toISOString() };
        g.order.push(mid);
        return { mid, count: g.order.length, max: g.maxPeople, name: g.name };
      });
      console.log("[circle] joined id=" + id + " now " + out.count + "/" + out.max);
      return json({ id, mid: out.mid, secret, name: out.name }, 200, cookieHeaders);
    }

    const g0 = await loadGroup(id);
    if (!g0 || g0.deleted) throw new HttpErr(404, "This group doesn't exist any more.", { gone: true });

    if (action === "state" && req.method === "GET") {
      const me = await auth(req, g0);
      return json(await viewOf(req, url, g0, me));
    }

    if (action === "answer" && req.method === "POST") {
      const b = await body(req);
      const text = String(b.text || "").trim().slice(0, 1000);
      if (!text) throw new HttpErr(400, "Write your answer first.");
      await mutate(id, async (g) => {
        const me = await auth(req, g);
        const key = dayKeyIn(g.tz);
        g.answers[key] = g.answers[key] || {};
        g.answers[key][me.id] = { text, at: new Date().toISOString() };
        // Keep 60 days of answers.
        const keys = Object.keys(g.answers).sort();
        while (keys.length > 60) delete g.answers[keys.shift() as string];
      });
      const g = (await loadGroup(id)) as Group;
      const me = await auth(req, g);
      const v = await viewOf(req, url, g, me);
      console.log("[circle] answered id=" + id + " " + v.answeredCount + "/" + v.count);
      return json(v);
    }

    if (action === "leave" && req.method === "POST") {
      await mutate(id, async (g) => {
        const me = await auth(req, g);
        delete g.members[me.id];
        g.order = g.order.filter((x) => x !== me.id);
        if (!g.order.length) g.deleted = true;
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
        delete g.members[who];
        g.order = g.order.filter((x) => x !== who);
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
