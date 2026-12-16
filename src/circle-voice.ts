// Vicini: a member's own voice on what they wrote. They agree first, record
// once, and ElevenLabs makes a voice from it (voice.ts, same as Nearune). It
// is deleted there when they delete it, record again, leave or are removed.
//
// A member's voice only ever reads words that member wrote in this group: the
// phone says which line, and the server looks up the words. Stories, and lines
// by someone without a recorded voice, are read by the phone's own voice and
// never reach ElevenLabs (Mark, Dec 15).
//
// One exception, agreed to separately (`gameAt`): in a Thruple's voice game the
// voice also reads the day's question (rules in circle-voice-game.ts).
import { cloneVoice, defaultVoiceId, parseVoiceSample, synthesizeSpeech } from "./voice";
import { eraseVoice } from "./circle-cleanup";
import { localizeOwn, translateSaid } from "./circle-lang";
import { rateLimit } from "./rate-limit";
import { currentDay, dayOf, demoMembers, questionFor, type Group, type Member } from "./circle";
import { ensureVoiceDay, guess, inVoiceGame } from "./circle-voice-game";
import { isBlocked } from "./circle-media";
import { HttpErr, notPaused, post, readBody, type Ctx, type Result } from "./circle-http";

export type Voice = { id: string; at: string; agreedAt: string; gameAt?: string };
const HOUR = 3600000;

// The last things read aloud, so six people playing one answer is one paid reading.
const read = new Map<string, Uint8Array>();
async function say(text: string, voice: string): Promise<Uint8Array> {
  const key = voice + "::" + text, hit = read.get(key);
  if (hit) return hit;
  const audio = await synthesizeSpeech(text, voice);
  if (!audio) throw new HttpErr(502, "Couldn't read that aloud just now. Try again in a minute.");
  if (read.size >= 60) read.delete(read.keys().next().value as string);
  read.set(key, audio);
  return audio;
}
export async function dropVoice(v: Voice | undefined): Promise<void> {
  if (!v) return;
  for (const k of [...read.keys()]) if (k.startsWith(v.id + "::")) read.delete(k);
  await eraseVoice(v.id);
}

/** What this member wrote, if the person asking may see it. */
function wordsOf(c: Ctx, m: Member, b: any): string {
  if (b.what === "caption") return m.share?.caption || "";
  if (b.what === "note") return m.link?.note || "";
  const day = currentDay(c.g);
  if (!c.g.answers[day]?.[c.me.id]) return ""; // answers and comments open once you've answered
  if (b.what === "answer") return c.g.answers[day]?.[m.id]?.text || "";
  if (b.what === "comment") return Object.values(c.g.comments?.[day] || {}).flat().find((x) => x.id === b.id && x.by === m.id)?.text || "";
  return "";
}

const refresh = (g: Group) => ensureVoiceDay(g, dayOf(g), demoMembers(g));
/** The day's question in the day's voice: in the mystery language, or in the reader's own once the answer is out. */
async function speakGame(c: Ctx, b: any): Promise<Uint8Array> {
  notPaused(c);
  const sample = demoMembers(c.g), r = c.g.voiceGame?.round;
  if (!r || !inVoiceGame(c.g, c.me.id, sample) || c.g.order.some((m) => isBlocked(c.me, m))) throw new HttpErr(404, "There's nothing to read aloud.");
  if (b.day !== r.day || r.day !== dayOf(c.g)) throw new HttpErr(409, "There's a new voice today. Pull down to refresh.");
  const lang = b.translated === true && r.done ? c.me.lang || "en" : r.lang, q = questionFor(c.g, r.day);
  let text = q;
  if (lang !== "en") {
    const own = await localizeOwn(lang, [q]);
    text = own.pending ? (await translateSaid(q, lang, "en")) || "" : own.lines[0];
  }
  const at = sample.indexOf(r.mid), voice = c.g.members[r.mid]?.voice?.id || (at >= 0 ? await defaultVoiceId(at % 2 ? "male" : "female") : "");
  if (!text || !voice) throw new HttpErr(502, "Couldn't read that aloud just now. Try again in a minute.");
  return say(text, voice);
}

export const VOICE_ACTIONS = "voice-record|voice-delete|voice-game|voice-guess|speak";

export async function voiceAction(c: Ctx): Promise<Result> {
  if (post(c, "voice-record")) {
    notPaused(c);
    const b = await readBody(c.req);
    if (b.agreed !== true) throw new HttpErr(400, "Agree first, then record.");
    const s = parseVoiceSample(b.dataUrl);
    if (!s.ok) throw new HttpErr(400, s.error === "too_short" ? "That was too short. Read the whole text aloud." : "That recording couldn't be read. Try again.");
    if (!rateLimit("circle-voice:" + c.id + ":" + c.me.id, 5, 24 * HOUR)) throw new HttpErr(429, "That's a lot of recordings for one day. Try again tomorrow.");
    const made = await cloneVoice(s.bytes, s.mimeType, "vicini-" + c.id + "-" + c.me.id);
    if (!made.ok) throw new HttpErr(502, "Couldn't make your voice just now. Try again in a minute.");
    const now = new Date().toISOString();
    try {
      const old = await c.change((_g, me) => { const was = me.voice; me.voice = { id: made.voiceId, at: now, agreedAt: now, ...(was?.gameAt ? { gameAt: was.gameAt } : {}) }; return was; });
      await dropVoice(old);
    } catch (e) { await eraseVoice(made.voiceId); throw e; } // left in the meantime
    console.log("[circle] voice recorded id=" + c.id);
    return "view";
  }
  if (post(c, "voice-delete")) {
    await dropVoice(await c.change((g, me) => { const was = me.voice; delete me.voice; refresh(g); return was; }));
    return "view";
  }
  // Into the voice game, after agreeing that the voice reads the day's question; or out of it.
  if (post(c, "voice-game")) {
    const b = await readBody(c.req);
    if (b.join === true) { notPaused(c); if (b.agreed !== true) throw new HttpErr(400, "Agree first, then join."); }
    await c.change((g, me) => {
      if (b.join !== true) { if (me.voice) delete me.voice.gameAt; }
      else if (g.groupType !== "thruple") throw new HttpErr(409, "The voice game is only in a Thruple.");
      else if (!me.voice) throw new HttpErr(409, "Record your voice first.");
      else me.voice.gameAt ||= new Date().toISOString();
      refresh(g);
    });
    return "view";
  }
  if (post(c, "voice-guess")) {
    notPaused(c);
    const b = await readBody(c.req);
    await c.change((g, me) => {
      refresh(g);
      const r = g.voiceGame?.round;
      if (!r || r.day !== b.day) throw new HttpErr(409, "There's a new voice today. Pull down to refresh.");
      if (!inVoiceGame(g, me.id, demoMembers(g)) || g.order.some((m) => isBlocked(me, m))) throw new HttpErr(409, "Join the voice game first.");
      if (!r.guesses[me.id] && !guess(g, me.id, r.day, String(b.who || ""))) throw new HttpErr(400, "Pick one of the other two.");
      refresh(g);
    });
    return "view";
  }
  if (post(c, "speak")) {
    if (!rateLimit("circle-speak:" + c.id, 120, HOUR)) throw new HttpErr(429, "That's a lot of listening. Try again in a little while.");
    const b = await readBody(c.req), who = String(b.who || "");
    if (b.what === "game") return new Response((await speakGame(c, b)) as any, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
    const m = Object.hasOwn(c.g.members, who) ? c.g.members[who] : null;
    let text = m && m.voice && !isBlocked(c.me, m.id) ? wordsOf(c, m, b) : "";
    if (!m?.voice || !text) throw new HttpErr(404, "There's nothing to read aloud.");
    if (b.translated === true) text = (await translateSaid(text, c.me.lang || "en", m.lang || "en")) || text;
    return new Response((await say(text, m.voice.id)) as any, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
  }
  return null;
}
