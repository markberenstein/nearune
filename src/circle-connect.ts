// Vicini: a member can connect their own Nearune. Their room shows a 6-letter
// code (like albalink.ts); typed into Vicini, their card in the group then
// shows their own song for today, the city they're traveling in and, only if
// they turn it on, the photo they shared in their room. Never anything about
// the other person, and never the line written about the song, which can
// mention them.
//
// Codes and connections live in a side file of their own, so nothing in the
// two-person room's record changes. Off unless VICINI_IN_ROOMS is set.
import { randomBytes } from "node:crypto";
import type { PersonKey, State } from "./types";
import { isPerson } from "./types";
import { loadState, localPhotoPath, photoKey, readSideFile, roomExists, s3, useS3, writeSideFile } from "./storage";
import { effectiveTz, isTraveling, todayKeyFor } from "./util";
import { normalizeCode } from "./albalink";
import { rateLimit } from "./rate-limit";
import type { Group, Member } from "./circle";
import { isBlocked } from "./circle-media";
import { HttpErr, get, post, readBody, type Ctx, type Result } from "./circle-http";

/** On the member: which connection, and whether their photo shows too. */
export type Connected = { id: string; photo?: boolean };
type Who = { room: string; who: PersonKey; at: string };
type Links = { codes: Record<string, Who>; on: Record<string, Who & { gid: string; crown?: true }> };

const FILE = "vicini-connect.json", DAYS = 7, HOUR = 3600000;
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I/L, as in albalink.ts
const keyOf = (roomId: string) => roomId || "main", roomOf = (k: string) => (k === "main" ? "" : k);

/** The same switch as the Vicini card in rooms (vicini-link.ts): on, off, or a list of rooms. */
export function viciniInRooms(roomId?: string): boolean {
  const v = (process.env.VICINI_IN_ROOMS || "").trim().toLowerCase();
  if ((process.env.GROUP_ROOMS || "").trim().toLowerCase() !== "on" || !v || v === "off") return false;
  return roomId === undefined || v === "on" || v.split(",").map((x) => x.trim()).includes(keyOf(roomId).toLowerCase());
}

let cache: Links | null = null, chain: Promise<unknown> = Promise.resolve();
async function links(): Promise<Links> {
  // A storage hiccup throws: starting over from an empty file would drop everyone's connection.
  if (!cache) { const raw = await readSideFile(FILE); cache = raw ? JSON.parse(raw) : { codes: {}, on: {} }; }
  return cache!;
}
function change<T>(fn: (l: Links) => T): Promise<T> {
  const next = chain.catch(() => {}).then(async () => {
    const l = structuredClone(await links()), out = fn(l);
    for (const [k, v] of Object.entries(l.codes)) if (Date.now() - Date.parse(v.at) > DAYS * 24 * HOUR) delete l.codes[k];
    await writeSideFile(FILE, JSON.stringify(l));
    cache = l;
    return out;
  });
  chain = next;
  return next;
}

// ---- the room's side (vicini-link.ts) -----------------------------------------

/** This person's code (the same one while it's fresh). */
export function roomCode(roomId: string, who: PersonKey): Promise<string> {
  const room = keyOf(roomId);
  return change((l) => {
    const fresh = Object.entries(l.codes).find(([, v]) => v.room === room && v.who === who && Date.now() - Date.parse(v.at) < (DAYS - 1) * 24 * HOUR);
    if (fresh) return fresh[0];
    let code = "";
    do { code = Array.from(randomBytes(6), (b) => LETTERS[b % LETTERS.length]).join(""); } while (l.codes[code]);
    l.codes[code] = { room, who, at: new Date().toISOString() };
    return code;
  });
}
export async function roomConnections(roomId: string, who: PersonKey): Promise<number> {
  return Object.values((await links()).on).filter((x) => x.room === keyOf(roomId) && x.who === who).length;
}
/** The groups this person connected from the room, newest first. `crown`: they chose to show it to their partner. */
export async function roomGroups(roomId: string, who: PersonKey): Promise<{ id: string; gid: string; crown: boolean }[]> {
  return Object.entries((await links()).on).filter(([, x]) => x.room === keyOf(roomId) && x.who === who)
    .sort(([, a], [, b]) => b.at.localeCompare(a.at)).map(([id, x]) => ({ id, gid: x.gid, crown: !!x.crown }));
}
/** Show or hide one group's crown in the room. Only the person it belongs to can. */
export async function roomCrown(roomId: string, who: PersonKey, id: string, show: boolean): Promise<void> {
  await change((l) => {
    const x = Object.hasOwn(l.on, id) ? l.on[id] : null;
    if (!x || x.room !== keyOf(roomId) || x.who !== who) return;
    if (show) x.crown = true; else delete x.crown;
  });
}
export async function roomDisconnect(roomId: string, who: PersonKey): Promise<void> {
  const mine = (x: Who) => x.room === keyOf(roomId) && x.who === who;
  await change((l) => { for (const all of [l.codes, l.on]) for (const [k, v] of Object.entries(all)) if (mine(v)) delete all[k]; });
}

// ---- the group's side ------------------------------------------------------------

/** Someone left the group, or disconnected there. */
export async function dropConnection(c: Connected | undefined): Promise<void> {
  if (c && (await links()).on[c.id]) await change((l) => { delete l.on[c.id]; });
}
async function roomPerson(g: Group, m: Member): Promise<{ roomId: string; who: PersonKey; state: State; person: any } | null> {
  if (!m.nearune) return null;
  const x = (await links()).on[m.nearune.id];
  if (!x || x.gid !== g.id) return null;
  const roomId = roomOf(x.room);
  if (!viciniInRooms(roomId) || !(await roomExists(roomId))) return null;
  const state = await loadState(roomId), person = (state.people as any)?.[x.who];
  return person?.confirmed && !(state as any).closed ? { roomId, who: x.who, state, person } : null;
}

const dayIn = (tz: string | undefined) => { try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz || "UTC" }).format(new Date()); } catch { return new Date().toISOString().slice(0, 10); } };

/** What a connected member's card adds, as `me` sees it. Only reads the room; never changes it. */
export async function connectedCard(g: Group, m: Member, me: Member) {
  if (!m.nearune || isBlocked(me, m.id)) return null;
  const r = await roomPerson(g, m).catch(() => null);
  if (!r) return null;
  const today = todayKeyFor(r.state), tz = effectiveTz(r.person, today) || r.person.tz;
  const s: any = (r.state as any).themeSongs?.[r.who];
  // Yesterday's song stays until today's is picked in the morning, as in Nearune.
  const recent = s && Date.parse(dayIn(tz)) - Date.parse(s.day) <= 86400000;
  return {
    song: recent ? { title: s.title, artist: s.artist, artworkUrl: s.artworkUrl || null, previewUrl: s.previewUrl || null, appleMusicUrl: s.appleMusicUrl || null, spotifyUrl: s.spotifyUrl || null } : null,
    travel: isTraveling(r.person, today) ? { location: r.person.travelLocation as string, tz: r.person.travelTz || null } : null,
    photoAt: m.nearune.photo && r.person.photoAt ? r.person.photoAt : null,
  };
}
/** For the member themself: is there something to connect, and what's on. */
export async function connectView(g: Group, me: Member) {
  const on = !!(await roomPerson(g, me).catch(() => null));
  return { available: viciniInRooms(), connected: on, photo: on && !!me.nearune?.photo };
}

export const CONNECT_ACTIONS = "nearune|nearune-photo";

export async function connectAction(c: Ctx): Promise<Result> {
  if (get(c, "nearune-photo")) {
    const m = c.g.members[c.url.searchParams.get("who") || ""];
    const card = m ? await connectedCard(c.g, m, c.me) : null, r = card?.photoAt ? await roomPerson(c.g, m) : null;
    if (!r) throw new HttpErr(404, "Not found");
    const f: any = useS3 && s3 ? s3.file(photoKey(r.roomId, r.who)) : Bun.file(localPhotoPath(r.roomId, r.who));
    if (!(await f.exists())) throw new HttpErr(404, "Not found");
    return new Response(await f.arrayBuffer(), { headers: { "content-type": "image/jpeg", "cache-control": "private, no-cache" } });
  }
  if (!post(c, "nearune")) return null;
  const b = await readBody(c.req);
  if (b.off === true) {
    await dropConnection(await c.change((_g, me) => { const was = me.nearune; delete me.nearune; return was; }));
    return "view";
  }
  if (typeof b.photo === "boolean" && b.code === undefined) {
    await c.change((_g, me) => { if (me.nearune) me.nearune.photo = b.photo; });
    return "view";
  }
  if (!viciniInRooms()) throw new HttpErr(404, "Connecting your Nearune isn't open yet.");
  if (!rateLimit("circle-connect:" + c.id, 20, HOUR)) throw new HttpErr(429, "Too many tries. Wait a little and try again.");
  const code = normalizeCode(b.code), id = crypto.randomUUID() as string;
  const found = await change((l) => {
    const x = code.length === 6 && Object.hasOwn(l.codes, code) ? l.codes[code] : null;
    if (!x || !isPerson(x.who) || !viciniInRooms(roomOf(x.room)) || Date.now() - Date.parse(x.at) > DAYS * 24 * HOUR) return false;
    delete l.codes[code]; // works once
    l.on[id] = { room: x.room, who: x.who, gid: c.id, at: new Date().toISOString() };
    return true;
  });
  if (!found) throw new HttpErr(400, "That code didn't work. Get a new one in your Nearune room.");
  try { await dropConnection(await c.change((_g, me) => { const was = me.nearune; me.nearune = { id, ...(b.photo === true ? { photo: true } : {}) }; return was; })); }
  catch (e) { await dropConnection({ id }); throw e; }
  console.log("[circle] nearune connected id=" + c.id);
  return "view";
}
