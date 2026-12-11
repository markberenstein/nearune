// Nearune ↔ Alba app link (Mark, Dec 10): a person can connect their own Alba
// app to their Nearune room. Once linked, Alba picks their song on their phone
// (with sleep, stress, calendar and music taste, which never leave the phone)
// and sends just the song and one private-safe line here; Nearune then stops
// picking a separate song for them (see themesong.ts).
//
// Linking: the room shows the person a 6-letter code (and an alba:// button
// that carries it). The Alba app sends the code to POST /api/alba/link and gets
// back a long token "<room>.<who>.<secret>"; only a hash of the secret is kept
// in the room. Codes live in a small side file so Alba can find the room
// without knowing it, are single-use, and expire after 7 days.

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { PersonKey, State, ThemeSong } from "./types";
import { isPerson } from "./types";
import { loadState, roomExists, saveState, readSideFile, writeSideFile } from "./storage";
import { effectiveTz, todayKeyFor } from "./util";
import { langCodeForName } from "./translate";

const CODES_KEY = "alba-link-codes.json";
const CODE_DAYS = 7;
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I/L
const HISTORY = 12;

export type AlbaLink = { code?: string; codeAt?: string; secretHash?: string; linkedAt?: string; lastSongDay?: string };

type CodeIndex = Record<string, { room: string; who: PersonKey; at: string }>;

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const roomKey = (roomId: string) => (roomId === "" ? "main" : roomId);
const roomFromKey = (k: string) => (k === "main" ? "" : k);

let codesCache: CodeIndex | null = null;
async function loadCodes(): Promise<CodeIndex> {
  if (codesCache) return codesCache;
  try { codesCache = JSON.parse((await readSideFile(CODES_KEY)) || "{}"); } catch { codesCache = {}; }
  return codesCache!;
}
async function saveCodes(c: CodeIndex): Promise<void> {
  const cutoff = Date.now() - CODE_DAYS * 864e5;
  for (const [k, v] of Object.entries(c)) if (Date.parse(v.at) < cutoff) delete c[k];
  codesCache = c;
  await writeSideFile(CODES_KEY, JSON.stringify(c));
}

function newCode(taken: CodeIndex): string {
  for (;;) {
    const b = randomBytes(6);
    let code = "";
    for (let i = 0; i < 6; i++) code += ALPHABET[b[i] % ALPHABET.length];
    if (!taken[code]) return code;
  }
}

export function normalizeCode(v: unknown): string {
  return String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
}

/** Whether each person in the room has linked their Alba app (safe to send to the page). */
export function albaLinkedFlags(state: State): Record<PersonKey, boolean> {
  const l: any = (state as any).albaLinks || {};
  return { mark: !!l.mark?.secretHash, nikita: !!l.nikita?.secretHash };
}

export function isAlbaLinked(state: State, who: PersonKey): boolean {
  return !!(state as any).albaLinks?.[who]?.secretHash;
}

/** The person's code to link Alba (reuses one that's still fresh). */
export async function linkCodeFor(roomId: string, who: PersonKey): Promise<string> {
  const codes = await loadCodes();
  const state = await loadState(roomId);
  const cur: AlbaLink | undefined = (state as any).albaLinks?.[who];
  const fresh = cur?.code && cur.codeAt && Date.now() - Date.parse(cur.codeAt) < (CODE_DAYS - 1) * 864e5 && codes[cur.code]?.room === roomKey(roomId) && codes[cur.code]?.who === who;
  if (fresh) return cur!.code!;
  const code = newCode(codes);
  const at = new Date().toISOString();
  if (cur?.code) delete codes[cur.code];
  codes[code] = { room: roomKey(roomId), who, at };
  await saveCodes(codes);
  await saveState(roomId, (s: any) => {
    s.albaLinks = { ...(s.albaLinks || {}), [who]: { ...(s.albaLinks?.[who] || {}), code, codeAt: at } };
  });
  return code;
}

/** Language the other person reads the song line in (same rule as themesong.ts). */
export function readerLangFor(state: State, who: PersonKey): string {
  const other: PersonKey = who === "mark" ? "nikita" : "mark";
  const reader: any = state.people?.[other]?.confirmed ? state.people[other] : state.people?.[who];
  const code = langCodeForName(reader?.travelLanguage || reader?.language) || "en";
  return code === "gib" || code === "tlh" ? "en" : code;
}

function otherName(state: State, who: PersonKey): string | null {
  const other: PersonKey = who === "mark" ? "nikita" : "mark";
  const p: any = state.people?.[other];
  return p?.confirmed && p?.name ? String(p.name).split(/\s+/)[0].slice(0, 40) : null;
}

/** Alba app sends the code; returns the token it keeps, or null when the code is wrong or used. */
export async function linkWithCode(rawCode: unknown): Promise<{ token: string; shareLocale: string; partnerName: string | null } | null> {
  const code = normalizeCode(rawCode);
  if (code.length !== 6) return null;
  const codes = await loadCodes();
  const hit = codes[code];
  if (!hit || Date.now() - Date.parse(hit.at) > CODE_DAYS * 864e5) return null;
  const roomId = roomFromKey(hit.room);
  if (roomId && !(await roomExists(roomId))) return null;
  const state = await loadState(roomId);
  const cur: AlbaLink | undefined = (state as any).albaLinks?.[hit.who];
  if (!state.people?.[hit.who] || cur?.code !== code) return null;
  const secret = randomBytes(24).toString("hex");
  const st = await saveState(roomId, (s: any) => {
    s.albaLinks = { ...(s.albaLinks || {}), [hit.who]: { secretHash: sha(secret), linkedAt: new Date().toISOString() } };
  });
  delete codes[code];
  await saveCodes(codes);
  console.log("[alba-link] linked room=" + hit.room + " who=" + hit.who);
  return { token: hit.room + "." + hit.who + "." + secret, shareLocale: readerLangFor(st, hit.who), partnerName: otherName(st, hit.who) };
}

/** Checks an Alba token; returns the room and person it belongs to. */
async function checkToken(token: unknown): Promise<{ roomId: string; who: PersonKey; state: State } | null> {
  const m = /^([a-zA-Z0-9]{1,40})\.(mark|nikita)\.([a-f0-9]{48})$/.exec(String(token || ""));
  if (!m) return null;
  const roomId = roomFromKey(m[1]);
  if (roomId && !(await roomExists(roomId))) return null;
  const who = m[2] as PersonKey;
  if (!isPerson(who)) return null;
  const state = await loadState(roomId);
  const want: string | undefined = (state as any).albaLinks?.[who]?.secretHash;
  if (!want) return null;
  const got = sha(m[3]);
  if (!timingSafeEqual(Buffer.from(got), Buffer.from(want))) return null;
  return { roomId, who, state };
}

function localDay(tz: string | undefined): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: tz || "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}
const httpsOrNull = (v: unknown) => (typeof v === "string" && /^https:\/\/[^\s"<>]{1,500}$/.test(v) ? v : null);
const text = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\r\n\t]+/g, " ").trim().slice(0, n) : "");

/** The Alba app's song for today, saved as this person's song in the room. */
export async function saveAlbaSong(token: unknown, song: any): Promise<{ ok: true; shareLocale: string; partnerName: string | null } | { ok: false; status: number; error: string }> {
  const link = await checkToken(token);
  if (!link) return { ok: false, status: 401, error: "not_linked" };
  const { roomId, who, state } = link;
  const person: any = state.people?.[who];
  const tz = effectiveTz(person, todayKeyFor(state)) || person?.tz;
  const day = localDay(tz);
  // The phone's date can be a day off the room's idea of their time zone (travel, midnight); accept ±1 day, saved as today.
  const sent = typeof song?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(song.date) ? Date.parse(song.date) : NaN;
  if (!Number.isFinite(sent) || Math.abs(sent - Date.parse(day)) > 864e5) return { ok: false, status: 400, error: "wrong_day" };
  const title = text(song?.title, 160), artist = text(song?.artist, 160);
  if (!title || !artist) return { ok: false, status: 400, error: "invalid" };
  const lang = readerLangFor(state, who);
  const st = await saveState(roomId, (s: any) => {
    const prev: ThemeSong | undefined = s.themeSongs?.[who];
    const history = [{ title, artist }, ...((prev?.history || []).filter((h) => !(h.title === title && h.artist === artist)))].slice(0, HISTORY);
    const saved: ThemeSong = {
      day,
      title,
      artist,
      reason: text(song?.shareReason, 400),
      lang: typeof song?.shareLocale === "string" ? song.shareLocale.slice(0, 12) : lang,
      artworkUrl: httpsOrNull(song?.artworkUrl),
      previewUrl: httpsOrNull(song?.previewUrl),
      appleMusicUrl: httpsOrNull(song?.appleMusicUrl),
      spotifyUrl: httpsOrNull(song?.spotifyUrl),
      history,
      fromAlba: true,
    };
    s.themeSongs = { ...(s.themeSongs || {}), [who]: saved };
    if (s.albaLinks?.[who]) s.albaLinks[who].lastSongDay = day;
  });
  console.log("[alba-link] song room=" + roomKey(roomId) + " who=" + who + " day=" + day);
  return { ok: true, shareLocale: readerLangFor(st, who), partnerName: otherName(st, who) };
}

/** Disconnect from the Alba app (token) or from the room (who). Nearune picks again from tomorrow. */
export async function unlinkByToken(token: unknown): Promise<boolean> {
  const link = await checkToken(token);
  if (!link) return false;
  await unlinkPerson(link.roomId, link.who);
  return true;
}

export async function unlinkPerson(roomId: string, who: PersonKey): Promise<void> {
  await saveState(roomId, (s: any) => {
    if (s.albaLinks?.[who]) delete s.albaLinks[who];
  });
  console.log("[alba-link] unlinked room=" + roomKey(roomId) + " who=" + who);
}

/** Link status for the Alba app's Settings (who it's shared with). */
export async function linkStatus(token: unknown): Promise<{ linked: boolean; shareLocale?: string; partnerName?: string | null }> {
  const link = await checkToken(token);
  if (!link) return { linked: false };
  return { linked: true, shareLocale: readerLangFor(link.state, link.who), partnerName: otherName(link.state, link.who) };
}
