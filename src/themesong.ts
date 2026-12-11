// Nearune — "song for today": each person's morning theme song, picked by
// Alba's song engine (alba.nearune.ai) from what Nearune already knows about
// them: their city's weather and time of day, the weekday and season, and their
// language. One song per person per local day (from 5am their time), saved in
// the room so both people see the same song all day.
//
// What goes to Alba: a rounded location (about 1 km), their language, their
// date and time zone, the titles of their last few songs (to avoid
// repeats), and a few plain details so the line can speak to their day: their
// city, any public holiday there today, whether they're traveling, and who
// they share the room with ("their partner", "family", "a friend"). No names,
// answers, photos or anything else from the room.
//
// Switched on per room with ALBA_SONG_ROOMS ("all", or a comma list of room
// ids; "main" is the original room). Needs ALBA_PARTNER_KEY, the same secret
// set on Alba's server.

import type { PersonKey, State, ThemeSong } from "./types";
import { loadState, saveState } from "./storage";
import { effectiveLocation, effectiveTz, isTraveling, todayKeyFor } from "./util";
import { holidaysOn } from "./holidays";
import { resolveCoords } from "./geo";
import { langCodeForName } from "./translate";
import { isAlbaLinked } from "./albalink";

const ALBA_URL = (process.env.ALBA_URL || "https://alba.nearune.ai").replace(/\/+$/, "");
const MORNING_HOUR = 5;
// A person linked to their Alba app gets the song from their phone; Nearune only picks one
// for them if none has arrived by noon their time (e.g. they didn't open Alba today).
const ALBA_FALLBACK_HOUR = 12;
const HISTORY = 12;

export function themeSongsOn(roomId: string): boolean {
  const list = (process.env.ALBA_SONG_ROOMS || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!process.env.ALBA_PARTNER_KEY || !list.length) return false;
  if (list.includes("all")) return true;
  return list.includes(roomId === "" ? "main" : roomId);
}

function localDayAndHour(tz: string | undefined): { day: string; hour: number } {
  const now = new Date();
  try {
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: tz || "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
    const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: tz || "UTC", hour: "numeric", hourCycle: "h23" }).format(now));
    return { day, hour: Number.isFinite(hour) ? hour : 12 };
  } catch {
    return { day: now.toISOString().slice(0, 10), hour: now.getUTCHours() };
  }
}

// Only one Alba request at a time per person, even if both people open the room at once.
const inflight = new Map<string, Promise<ThemeSong | null>>();
// After a failed request, wait before asking Alba again for that person.
const retryAfter = new Map<string, number>();

async function askAlba(state: State, who: PersonKey, day: string, tz: string | undefined): Promise<Omit<ThemeSong, "day" | "history"> | null> {
  const today = todayKeyFor(state);
  const person = state.people?.[who];
  const place = effectiveLocation(person, today);
  if (!person || !place) return null;
  const coords = await resolveCoords(place);
  const lang = langCodeForName((person as any).travelLanguage || person.language) || "en";
  const code = lang === "gib" || lang === "tlh" ? "en" : lang;
  const cc = coords?.country && /^[a-z]{2}$/i.test(coords.country) ? "-" + coords.country.toUpperCase() : "";
  const recent = (state.themeSongs?.[who]?.history || []).map((s) => ({ title: s.title, artist: s.artist }));
  const context = await dayContext(state, who, place, coords?.country, day, today);
  // The line is read by the other person once they've joined, so it's written in their language.
  const other: PersonKey = who === "mark" ? "nikita" : "mark";
  const reader = state.people?.[other]?.confirmed ? state.people[other] : person;
  const readerLang = langCodeForName((reader as any).travelLanguage || reader!.language) || code;
  const lineCode = readerLang === "gib" || readerLang === "tlh" ? "en" : readerLang;
  const res = await fetch(ALBA_URL + "/api/partner/song", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + process.env.ALBA_PARTNER_KEY },
    body: JSON.stringify({
      date: day,
      locale: code + cc,
      timeZone: tz,
      ...(coords ? { location: { lat: Math.round(coords.lat * 100) / 100, lon: Math.round(coords.lon * 100) / 100 } } : {}),
      signals: {},
      taste: { genres: [], artists: [] },
      recent,
      context,
      lineLocale: lineCode,
    }),
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) throw new Error("alba " + res.status);
  const s = (await res.json()) as any;
  if (!s?.title || !s?.artist) return null;
  return {
    title: String(s.title).slice(0, 160),
    artist: String(s.artist).slice(0, 160),
    reason: String(s.reason || "").slice(0, 400),
    lang: lineCode,
    artworkUrl: typeof s.artworkUrl === "string" ? s.artworkUrl : null,
    previewUrl: typeof s.previewUrl === "string" ? s.previewUrl : null,
    appleMusicUrl: typeof s.appleMusicUrl === "string" ? s.appleMusicUrl : null,
    spotifyUrl: typeof s.spotifyUrl === "string" ? s.spotifyUrl : null,
  };
}

function refreshRound(roomId: string): string {
  for (const item of (process.env.ALBA_SONG_REFRESH || "").split(",")) {
    const [room, round] = item.trim().split(":");
    if (round && (room === roomId || (room === "main" && roomId === ""))) return round;
  }
  return "";
}

// Who they share the room with, in Alba's words (only once the other person has joined).
function sharedWith(state: State, who: PersonKey): string | undefined {
  const other: PersonKey = who === "mark" ? "nikita" : "mark";
  if (!state.people?.[other]?.confirmed) return undefined;
  if (state.origin === "friend") return "new_friend";
  // Rooms from before the relationship field (including the main room) count as partners, as everywhere else in Nearune.
  const rel = state.relationship || "significant_other";
  return rel === "significant_other" ? "partner" : rel === "family" ? "family" : rel === "friend" ? "friend" : undefined;
}

async function dayContext(state: State, who: PersonKey, place: string, cc: string | undefined, day: string, today: string) {
  let holiday = "";
  if (cc && /^[a-z]{2}$/i.test(cc)) {
    try {
      let countryName = cc.toUpperCase();
      try { countryName = new Intl.DisplayNames(["en"], { type: "region" }).of(cc.toUpperCase()) || countryName; } catch {}
      holiday = (await holidaysOn(cc.toLowerCase(), day, countryName))[0]?.name || "";
    } catch {}
  }
  return {
    place: place.slice(0, 80),
    ...(holiday ? { holiday: holiday.slice(0, 80) } : {}),
    traveling: isTraveling(state.people?.[who], today),
    ...(sharedWith(state, who) ? { sharedWith: sharedWith(state, who) } : {}),
  };
}

/** Today's song for one person: the saved one, a new one once it's morning for them, or null. */
export async function themeSongFor(roomId: string, state: State, who: PersonKey): Promise<ThemeSong | null> {
  const person = state.people?.[who];
  if (!person?.location) return null;
  const tz = effectiveTz(person, todayKeyFor(state)) || person.tz;
  const { day, hour } = localDayAndHour(tz);
  const saved = state.themeSongs?.[who] || null;
  // One-time re-pick for chosen rooms (ALBA_SONG_REFRESH="main:2", a room id and a round), e.g. after a change to the line.
  const round = refreshRound(roomId);
  const stale = !!round && saved?.refresh !== round;
  if (saved && saved.day === day && (!stale || saved.fromAlba)) return saved;
  // Before 5am their time, keep showing yesterday's song.
  if (hour < MORNING_HOUR) return saved;
  // Linked to Alba: wait for their own song until noon.
  if (isAlbaLinked(state, who) && hour < ALBA_FALLBACK_HOUR) return saved;
  const key = roomId + "|" + who;
  if ((retryAfter.get(key) || 0) > Date.now()) return saved;
  const running = inflight.get(key);
  if (running) return running;
  const p = (async () => {
    try {
      const fresh = await askAlba(state, who, day, tz);
      if (!fresh) return saved;
      const history = [{ title: fresh.title, artist: fresh.artist }, ...(saved?.history || [])].slice(0, HISTORY);
      const song: ThemeSong = { ...fresh, day, history, ...(round ? { refresh: round } : {}) };
      let kept: ThemeSong | null = null;
      await saveState(roomId, (s) => {
        // Their Alba app's song may have arrived while this one was being picked; it wins.
        const cur = s.themeSongs?.[who];
        if (cur && cur.fromAlba && cur.day === day) { kept = cur; return; }
        s.themeSongs = { ...(s.themeSongs || {}), [who]: song };
      });
      return kept || song;
    } catch (err) {
      console.error("[theme-song]", roomId || "main", who, (err as Error).message);
      retryAfter.set(key, Date.now() + 10 * 60_000);
      return saved;
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, p);
  return p;
}

export async function themeSongsForRoom(roomId: string): Promise<Record<PersonKey, ThemeSong | null> | null> {
  if (!themeSongsOn(roomId)) return null;
  const state = await loadState(roomId);
  const [mark, nikita] = await Promise.all([themeSongFor(roomId, state, "mark"), themeSongFor(roomId, state, "nikita")]);
  // The list of past songs stays on the server.
  const strip = (s: ThemeSong | null) => (s ? { ...s, history: [] } : null);
  return { mark: strip(mark), nikita: strip(nikita) };
}
