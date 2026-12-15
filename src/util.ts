// Nearune — small shared helpers.

import type { State, PersonKey, PersonProfile } from "./types";

export function json(data: unknown, init?: ResponseInit): Response {
  return Response.json(data, init);
}

// A keyed (HMAC) hash of an email address — used only to answer "have we
// seen this email before, and where" without ever storing the address
// itself anywhere. Unlike a plain hash, this can't be matched against a
// rainbow table of common emails even if someone got hold of the index
// file, because the secret never leaves the server.
//
// Set EMAIL_HASH_SECRET in the deploy environment for production; the
// fallback here only exists so local dev doesn't crash without it.
export async function hashEmail(email: string): Promise<string> {
  const secret = Bun.env.EMAIL_HASH_SECRET || "same-sky-dev-secret-change-me";
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(email.trim().toLowerCase()));
  return Buffer.from(sig).toString("hex");
}

export function isValidEmail(s: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

// Accepts what people actually type for an Instagram username — "@mark.b",
// "mark.b", or a pasted profile link like "https://instagram.com/mark.b/?hl=en"
// — and returns the bare lowercase handle, or null if it isn't a valid
// Instagram username (1-30 chars of letters, digits, "." and "_"). Nothing
// here can PROVE the person owns that account; see /api/register for how
// that limits what a handle sign-up is allowed to do.
export function normalizeInstagramHandle(raw: string): string | null {
  let s = (raw || "").trim();
  s = s.replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^(www\.)?instagram\.com\//i, "");
  s = s.split(/[/?#]/)[0];
  s = s.replace(/^@+/, "").toLowerCase();
  if (!/^[a-z0-9._]{1,30}$/.test(s)) return null;
  // An email (or website) typed into the handle box often loses its "@" and
  // ends up looking like "steve.gmail.com" — not a real handle, so refuse it.
  if (/\.(com|net|org|edu|gov|io|co|me|us|uk|in|info)$/.test(s)) return null;
  return s;
}

export async function readJson(req: Request): Promise<any> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

// Email passes through only this one outbound request — never stored.
export async function sendViaResend(to: string, subject: string, html: string): Promise<{ ok: boolean; error?: string }> {
  const key = Bun.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: "no_key" };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + key },
      body: JSON.stringify({ from: "Nearune <onboarding@resend.dev>", to: [to], subject, html }),
    });
    if (res.ok) return { ok: true };
    let msg = "send_failed";
    try {
      const d: any = await res.json();
      if (d && d.message) msg = d.message;
    } catch {}
    return { ok: false, error: msg };
  } catch {
    return { ok: false, error: "network_error" };
  }
}

// SendGrid — used instead of Resend when SENDGRID_API_KEY is set. Unlike
// Resend's sandbox sender (which can only email the account owner until a
// full domain is verified), SendGrid's free Single Sender Verification lets
// one already-owned address (no domain needed) send to anyone.
export async function sendViaSendGrid(to: string, subject: string, html: string): Promise<{ ok: boolean; error?: string }> {
  const key = Bun.env.SENDGRID_API_KEY;
  if (!key) return { ok: false, error: "no_key" };
  const fromEmail = Bun.env.SENDGRID_FROM_EMAIL;
  if (!fromEmail) return { ok: false, error: "no_from_email" };
  try {
    const res = await fetch("https://api.sendgrid.com/v3/mail/send", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + key },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: to }] }],
        from: { email: fromEmail, name: "Nearune" },
        subject,
        content: [{ type: "text/html", value: html }],
      }),
    });
    if (res.ok) return { ok: true };
    let msg = "send_failed";
    try {
      const d: any = await res.json();
      if (d && d.errors && d.errors[0] && d.errors[0].message) msg = d.errors[0].message;
    } catch {}
    return { ok: false, error: msg };
  } catch {
    return { ok: false, error: "network_error" };
  }
}

// Tries SendGrid first (works for any recipient, once a single sender is
// verified — see sendViaSendGrid above), falling back to Resend so nothing
// breaks before SendGrid is configured.
export async function sendEmail(to: string, subject: string, html: string): Promise<{ ok: boolean; error?: string }> {
  if (Bun.env.SENDGRID_API_KEY) return sendViaSendGrid(to, subject, html);
  return sendViaResend(to, subject, html);
}

// A room's day rolls over at 6:30am in whichever of its two people's home
// time zones is furthest ahead. A room whose people's zones aren't both known
// yet (or the legacy room, whose zones are fixed) falls back to Asia/Kolkata,
// which is what every room used before per-room rollover existed — so the
// legacy Mark (Los Angeles) + Nikita (Kolkata) room is unchanged. Home zones
// only (not travel zones) keep the day stable while someone is traveling.
// The client (page.ts dateKey()) implements the exact same rule.
const DEFAULT_ROLLOVER_TZ = "Asia/Kolkata";

function tzOffsetMinutes(tz: string, at: Date): number | null {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(at);
    const g = (t: string) => +parts.find((p) => p.type === t)!.value;
    const asUtc = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour") % 24, g("minute"));
    return Math.round((asUtc - Math.floor(at.getTime() / 60000) * 60000) / 60000);
  } catch { return null; }
}

export function rolloverTzOf(people: State["people"] | undefined, at: Date = new Date()): string {
  let best: string | null = null, bestOff = -Infinity;
  for (const k of ["mark", "nikita"] as PersonKey[]) {
    const tz = people?.[k]?.tz;
    if (!tz) continue;
    const off = tzOffsetMinutes(tz, at);
    if (off !== null && off > bestOff) { bestOff = off; best = tz; }
  }
  return best || DEFAULT_ROLLOVER_TZ;
}

export function dayKeyIn(tz: string, at: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(at);
  const g = (t: string) => +parts.find((p) => p.type === t)!.value;
  let ms = Date.UTC(g("year"), g("month") - 1, g("day"));
  if (g("hour") % 24 < 6 || (g("hour") % 24 === 6 && g("minute") < 30)) ms -= 86400000;
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

// This room's current day key.
export function todayKeyFor(state: { people?: State["people"] } | null | undefined): string {
  return dayKeyIn(rolloverTzOf(state?.people));
}

// The original global day key (6:30am Asia/Kolkata) — still used for the
// app-wide daily self-check, which runs once for all rooms.
export function todayKeyPT(): string {
  return dayKeyIn(DEFAULT_ROLLOVER_TZ);
}

// How many days before a scheduled travelFrom date the travel override can
// kick in early, when the person opted into travelShowEarly (see
// types.ts's PersonProfile) — a few days' heads-up for their partner
// instead of switching over right on the morning of.
const TRAVEL_EARLY_DAYS = 2;

// Whether `person`'s travel override (travelLocation/travelFrom/
// travelUntil/travelShowEarly — see types.ts) is in effect as of
// `todayKey`: a travel city is set, we're not past travelUntil, and we're
// at or after travelFrom itself — or, with travelShowEarly on,
// TRAVEL_EARLY_DAYS before it. No travelFrom means travel started the
// moment it was saved, so it's always "at or after" it.
function travelActive(person: PersonProfile | undefined, todayKey: string): boolean {
  if (!person?.travelLocation) return false;
  if (person.travelUntil && person.travelUntil < todayKey) return false;
  if (person.travelFrom && person.travelFrom > todayKey) {
    const earliestShow = person.travelShowEarly ? keyOffsetDays(person.travelFrom, -TRAVEL_EARLY_DAYS) : person.travelFrom;
    if (todayKey < earliestShow) return false;
  }
  return true;
}

// Where `who` should be treated as being right now, for weather and the
// local-lore line only (see types.ts's travel* fields) — their travel city
// while travelActive(), their registered home location otherwise.
// `todayKey` is todayKeyPT()'s result, passed in rather than recomputed
// here so a caller already holding it doesn't fetch the date twice.
export function effectiveLocation(person: PersonProfile | undefined, todayKey: string): string {
  if (travelActive(person, todayKey)) return person!.travelLocation!;
  return person?.location || "";
}

// Same idea as effectiveLocation, but for `who`'s own clock: their travel
// city's resolved timezone (travelTz) while travelActive(), their
// registered home tz otherwise.
export function effectiveTz(person: PersonProfile | undefined, todayKey: string): string | undefined {
  if (travelActive(person, todayKey) && person?.travelTz) return person.travelTz;
  return person?.tz;
}

// Whether `who` is currently (or, with travelShowEarly, about to be shown
// as) traveling — drives the small "✈️ traveling" marker next to their
// clock/weather/lore so their partner knows what they're seeing is a
// travel city, not home.
export function isTraveling(person: PersonProfile | undefined, todayKey: string): boolean {
  return travelActive(person, todayKey);
}

export function isDayComplete(state: State, key: string): boolean {
  const a = state.answers[key];
  return !!(a && a.mark && a.mark.text && a.nikita && a.nikita.text);
}

// How many of the two people (0/1/2) have NOT yet answered the given day's
// question — this is what both people's app-icon badges show (same number
// on both devices): 2 while neither has answered, 1 once one of you has,
// 0 once you both have.
export function unansweredCount(state: State, key: string): number {
  const a = state.answers[key];
  // A room where only one person has joined so far only counts that
  // person, so a solo user's badge clears once they've answered. The
  // legacy room (no registered people at all) keeps counting both slots.
  const people = state.people;
  const anyRegistered = !!(people && (people.mark || people.nikita));
  let n = 0;
  for (const who of ["mark", "nikita"] as PersonKey[]) {
    if (anyRegistered && !people![who]) continue;
    if (!a || !a[who] || !a[who]!.text) n++;
  }
  return n;
}

// True when exactly one of the two slots has a registered person.
export function isSoloRoom(state: State): boolean {
  const p = state.people;
  return !!(p && (!!p.mark !== !!p.nikita));
}

export function totalCompleteDays(state: State): number {
  return Object.keys(state.answers).filter((k) => isDayComplete(state, k)).length;
}

// Counts complete days on/after startKey — unlocks pieces per day of this round.
export function daysCompleteSince(state: State, startKey: string): number {
  return Object.keys(state.answers).filter((k) => k >= startKey && isDayComplete(state, k)).length;
}

function keyOffsetDays(key: string, delta: number): string {
  const bits = key.split("-").map(Number);
  const d = new Date(Date.UTC(bits[0], bits[1] - 1, bits[2]) + delta * 86400000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

// How many consecutive days (ending on key, inclusive) were both complete,
// as of that day — 0 if that day itself wasn't completed. Mirrors the
// "streak" shown on the Today tab, just evaluated as of a past date.
export function streakLengthAt(state: State, key: string): number {
  if (!isDayComplete(state, key)) return 0;
  let count = 0;
  let cursor = key;
  while (isDayComplete(state, cursor)) {
    count++;
    cursor = keyOffsetDays(cursor, -1);
  }
  return count;
}

// Keeping the streak alive earns more pieces per day, not just one: 5 days
// running bumps it to 2 a day, 10 days running bumps it to 3.
export function piecesForStreakLength(streakLen: number): number {
  if (streakLen >= 10) return 3;
  if (streakLen >= 5) return 2;
  return 1;
}

// 20 pieces, 5 across and 4 down (Mark, Dec 13: 25 was too many).
export const PUZZLE_TOTAL = 20;
// Make a friend rooms that became friends get a quicker 10-piece puzzle
// (Mark, Nov 30); everyone else gets 20.
export const PUZZLE_TOTAL_FRIEND = 10;
export function puzzleTotal(state: State): number {
  return state && state.origin === "friend" ? PUZZLE_TOTAL_FRIEND : PUZZLE_TOTAL;
}

// The authoritative unlocked-piece count for the current puzzle round —
// computed here (not just on the client) so every device sees the same
// number straight from the server, including the streak speed-up above.
export function puzzleUnlockedCount(state: State): number {
  const PUZZLE_TOTAL = puzzleTotal(state);
  if (state.puzzleSolved) return PUZZLE_TOTAL;
  if (!state.puzzleRoundStartDate) return 0;
  const start = state.puzzleRoundStartDate;
  let unlocked = 0;
  for (const k of Object.keys(state.answers)) {
    if (k >= start && isDayComplete(state, k)) unlocked += piecesForStreakLength(streakLengthAt(state, k));
  }
  unlocked += state.puzzleBonusCredits || 0;
  return Math.min(Math.max(unlocked, 0), PUZZLE_TOTAL);
}

export function normalizeGuess(s: string): string {
  return (s || "")
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ");
}

export function guessMatches(guess: string, answer: string): boolean {
  const g = normalizeGuess(guess);
  const a = normalizeGuess(answer);
  if (!g || !a) return false;
  if (g === a) return true;
  if (g.length >= 4 && a.indexOf(g) !== -1) return true;
  if (a.length >= 4 && g.indexOf(a) !== -1) return true;
  return false;
}

// Pulls the next queued picture into "current" (carrying the one-piece bonus
// if it was earned by a correct guess), or clears current entirely once the
// batch is exhausted so the upload form reappears.
export function advanceQueue(s: State) {
  const bonus = !!s.puzzlePendingBonus;
  if (s.puzzleQueue && s.puzzleQueue.length > 0) {
    const next = s.puzzleQueue.shift()!;
    s.puzzleCurrentId = next.id;
    s.puzzleAnswer = next.answer;
    if (next.question) s.puzzleQuestion = next.question; else delete s.puzzleQuestion;
    s.puzzleRoundStartDate = todayKeyFor(s);
    s.puzzleBonusCredits = bonus ? 1 : 0;
    delete s.puzzleRoundBase;
  } else {
    delete s.puzzleCurrentId;
    delete s.puzzleAnswer;
    delete s.puzzleQuestion;
    delete s.puzzleSetBy;
    delete s.puzzleRoundBase;
    delete s.puzzleRoundStartDate;
    delete s.puzzleBonusCredits;
  }
  s.puzzleSolved = false;
  s.puzzlePendingBonus = false;
  delete s.puzzleLastGuessDate;
  delete s.puzzleLastGuessBy;
  delete s.puzzleLastGuessText;
  delete s.puzzleLastGuessCorrect;
}

// Strips the secret puzzle answer and live confirm/invite tokens (client
// only sees a pending boolean, never the token itself). Also strips each
// person's cloned-voice provider id (see types.ts's PersonProfile.voiceId)
// down to a plain hasVoice boolean, same idea.
export function forClient(state: State): State {
  const { pendingConfirm, pendingInvite, reports, friendDevices, flags, themeSongs, usedInvites, albaLinks, vicini, ...base } = state as any;
  const pc: Record<string, boolean> = {};
  if (pendingConfirm) for (const k of Object.keys(pendingConfirm)) pc[k] = true;
  const pi: Record<string, boolean> = {};
  // Invites sent to an Instagram handle (no email involved) — the handle is
  // what the inviter typed, not a secret, and the client needs it to word
  // the "send them this link yourself" note correctly after a reload.
  const piHandle: Record<string, string> = {};
  // When each pending invite was sent (a timestamp, not a secret) — lets the
  // client nudge the inviter after a couple of days with no sign-up.
  const piAt: Record<string, string> = {};
  // When someone first opened it: the room page says "Not opened yet" until then.
  const piOpened: Record<string, string> = {};
  const piLink: Record<string, boolean> = {};
  if (pendingInvite) {
    for (const k of Object.keys(pendingInvite)) {
      pi[k] = true;
      if (pendingInvite[k] && pendingInvite[k].at) piAt[k] = pendingInvite[k].at;
      if (pendingInvite[k] && pendingInvite[k].instagram) piHandle[k] = pendingInvite[k].instagram;
      if (pendingInvite[k] && pendingInvite[k].link) piLink[k] = true;
      if (pendingInvite[k] && pendingInvite[k].openedAt) piOpened[k] = pendingInvite[k].openedAt;
    }
  }
  // Computed fresh on every response — the client displays this number
  // as-is rather than recomputing it, so both devices always agree.
  const puzzleUnlocked = puzzleUnlockedCount(state);
  // Never Have I Ever: nobody sees the other's answer until both are in.
  let nhieOut: any = undefined;
  if (state.nhie) {
    const v = state.nhie.votes || {};
    const both = !!(v.mark && v.nikita);
    // Comments are open as soon as someone has answered; the page only shows
    // the current round's comments to a person once they have answered too.
    const comments: Record<string, any> = state.nhie.comments || {};
    nhieOut = { round: state.nhie.round, text: state.nhie.text, voted: { mark: !!v.mark, nikita: !!v.nikita }, votes: both ? v : {}, history: state.nhie.history || [], comments };
  }
  // todayKey: the room's current day (its 6:30am rollover), so the home
  // screen can tell whether today's question is answered without redoing
  // the rollover math.
  const withFlags = { ...base, pendingConfirm: pc, pendingInvite: pi, pendingInviteHandle: piHandle, pendingInviteLink: piLink, pendingInviteAt: piAt, pendingInviteOpenedAt: piOpened, puzzleUnlocked, nhie: nhieOut, todayKey: todayKeyFor(state), albaLinked: { mark: !!(albaLinks && albaLinks.mark && albaLinks.mark.secretHash), nikita: !!(albaLinks && albaLinks.nikita && albaLinks.nikita.secretHash) } } as any as State;
  if (withFlags.people) {
    const strippedPeople: any = {};
    for (const k of Object.keys(withFlags.people)) {
      const p: any = (withFlags.people as any)[k];
      const { voiceId, seenFrom, homeSeenAt, ...rest } = p;
      strippedPeople[k] = { ...rest, hasVoice: !!voiceId };
    }
    (withFlags as any).people = strippedPeople;
  }
  // The answer is revealed once the puzzle is solved OR every piece is unlocked.
  if (withFlags.puzzleSolved || puzzleUnlocked >= puzzleTotal(state)) return withFlags;
  const { puzzleAnswer, ...rest } = withFlags;
  return rest as State;
}
