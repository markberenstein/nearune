// Vicini: a member's own voice on what they wrote. They agree first, record
// once, and ElevenLabs makes a voice from it (voice.ts, same as Nearune). It
// is deleted there when they delete it, record again, leave or are removed.
//
// A member's voice only ever reads words that member wrote in this group: the
// phone says which line, and the server looks up the words.
import { cloneVoice, defaultVoiceId, deleteVoice, parseVoiceSample, synthesizeSpeech } from "./voice";
import { voiceGenderForName } from "./ai";
import { translateSaid } from "./circle-lang";
import { rateLimit } from "./rate-limit";
import { currentDay, type Member } from "./circle";
import { isBlocked } from "./circle-media";
import { HttpErr, notPaused, post, readBody, type Ctx, type Result } from "./circle-http";

export type Voice = { id: string; at: string; agreedAt: string };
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
  await deleteVoice(v.id);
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

export const VOICE_ACTIONS = "voice-record|voice-delete|speak";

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
      const old = await c.change((_g, me) => { const was = me.voice; me.voice = { id: made.voiceId, at: now, agreedAt: now }; return was; });
      await dropVoice(old);
    } catch (e) { await deleteVoice(made.voiceId); throw e; } // left in the meantime
    console.log("[circle] voice recorded id=" + c.id);
    return "view";
  }
  if (post(c, "voice-delete")) {
    await dropVoice(await c.change((_g, me) => { const was = me.voice; delete me.voice; return was; }));
    return "view";
  }
  if (post(c, "speak")) {
    if (!rateLimit("circle-speak:" + c.id, 120, HOUR)) throw new HttpErr(429, "That's a lot of listening. Try again in a little while.");
    const b = await readBody(c.req), who = String(b.who || "");
    let text = "", voice = "", own = false;
    if (b.what === "text") { // stories and questions, always in a stock voice
      text = typeof b.text === "string" ? b.text.trim().slice(0, 1000) : "";
      voice = text ? await defaultVoiceId("neutral") : "";
    } else {
      const m = Object.hasOwn(c.g.members, who) ? c.g.members[who] : null;
      if (m && !isBlocked(c.me, m.id)) text = wordsOf(c, m, b);
      if (m && text) {
        if (b.translated === true) text = (await translateSaid(text, c.me.lang || "en", m.lang || "en")) || text;
        own = !!m.voice;
        voice = m.voice?.id || (await defaultVoiceId(await voiceGenderForName(m.name)));
      }
    }
    if (!text) throw new HttpErr(404, "There's nothing to read aloud.");
    return new Response((await say(text, voice)) as any, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store", "x-vicini-voice": own ? "own" : "stock" } });
  }
  return null;
}
