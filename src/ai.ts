import { recordClaude } from "./usage";
// Nearune — puzzle-guess judging via Claude. util.ts's guessMatches() (exact
// or substring match on normalized text) is the fast, free, always-available
// first check; this is the slower fallback for "right idea, different
// words" guesses that substring matching can't catch (synonyms, paraphrase,
// typos past what substring forgives, a plural/singular mismatch, etc).
// Mirrors voice.ts's shape: gated behind an env var, every failure mode
// collapses to a single return value the caller treats uniformly.

const ANTHROPIC_BASE = "https://api.anthropic.com/v1/messages";
// Haiku: this is a small yes/no classification on a couple of short
// strings, not a task that benefits from a bigger/slower model.
const MODEL = "claude-haiku-4-5-20251001";

// Returns true/false once Claude has judged it, or null when no judgment
// was possible (no key configured, or the call failed) — null is NOT "no",
// so callers must keep their own non-AI check as the real fallback rather
// than treating null as a rejected guess.
export async function aiGuessMatches(guess: string, answer: string): Promise<boolean | null> {
  const key = Bun.env.ANTHROPIC_API_KEY;
  if (!key || !guess.trim() || !answer.trim()) return null;
  try {
    const res = await fetch(ANTHROPIC_BASE, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 5,
        system:
          "You judge whether a guess at a trivia-style answer counts as correct. " +
          "The guesser and the answer-setter are a couple playing a private memory " +
          "game together, so be generous: accept paraphrases, synonyms, minor " +
          "misspellings, missing articles, and partial-but-unambiguous answers " +
          "(e.g. a last name alone when the full answer is a full name, or a " +
          "nickname for a place/person). Reject only when the guess names a " +
          "genuinely different thing, or is too vague/generic to show the " +
          "guesser actually knows the specific answer. Reply with exactly one " +
          "word: YES or NO. No punctuation, no explanation.",
        messages: [
          { role: "user", content: "Correct answer: " + answer + "\nGuess: " + guess },
        ],
      }),
    });
    if (!res.ok) return null;
    const data: any = await res.json();
    recordClaude("guess", data);
    const text = (data && data.content && data.content[0] && data.content[0].text) || "";
    const verdict = text.trim().toUpperCase();
    if (verdict.indexOf("YES") === 0) return true;
    if (verdict.indexOf("NO") === 0) return false;
    return null;
  } catch {
    return null;
  }
}

// Content screening for user-shared photos and short text (photo comments,
// puzzle answers/questions). Fails CLOSED: anything other than a clear "OK"
// verdict (no key, API error, unparsable reply) means "unavailable", and the
// caller refuses the upload rather than letting unchecked content through.
export type ModerationResult = "ok" | "blocked" | "unavailable";

// Why something was blocked (Mark, Nov 30), so the person gets a clear message
// and the Nearune team gets a note in Slack. part: what was the problem, the
// picture or the words; why: one short category.
export type ModerationDetail = { verdict: ModerationResult; part?: "image" | "text"; why?: string };
const BLOCK_WHYS = ["sexual", "minor", "violence", "selfharm", "hate", "threat", "drugs", "weapon"];
export let lastModeration: ModerationDetail = { verdict: "ok" };

export async function moderateContent(opts: { image?: Uint8Array; text?: string }): Promise<ModerationResult> {
  const d = await moderateContentDetail(opts);
  lastModeration = d;
  return d.verdict;
}

export async function moderateContentDetail(opts: { image?: Uint8Array; text?: string }): Promise<ModerationDetail> {
  const key = Bun.env.ANTHROPIC_API_KEY;
  if (!key) return { verdict: "unavailable" };
  const text = (opts.text || "").trim();
  if (!opts.image && !text) return { verdict: "ok" };
  if (opts.image && opts.image.length > 4 * 1024 * 1024) return { verdict: "unavailable" };
  try {
    const content: any[] = [];
    if (opts.image) {
      content.push({
        type: "image",
        source: { type: "base64", media_type: "image/jpeg", data: Buffer.from(opts.image).toString("base64") },
      });
    }
    content.push({ type: "text", text: text ? "Accompanying text: " + text : "(no text)" });
    const res = await fetch(ANTHROPIC_BASE, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 12,
        // Relaxed a little (Mark, Nov 30): adults sharing everyday photos with
        // someone they chose. Clothed people are fine however the photo is
        // framed; only nudity, sexual acts or clearly sexual posing is blocked.
        system:
          "You are a content-safety screen for a private app where adults share everyday photos, puzzles and short notes with someone they chose. " +
          "Block only: nudity (exposed genitals, buttocks or female nipples), sexual acts, or a pose or caption that is clearly sexual in intent; " +
          "anything sexual or revealing involving someone who may be under 18; graphic violence or gore; self-harm; " +
          "hate symbols or hate speech; harassment or threats; illegal drugs being used or sold; weapons shown in a threatening way. " +
          "Allow everything else, including clothed people in any framing or crop, shorts, crop tops, swimwear, gym and beach photos, " +
          "jokes, word puzzles and rebuses, kissing and hugging, alcohol, and mild swearing. When unsure, allow. " +
          "Reply with exactly OK, or with BLOCK then IMAGE or TEXT (which part is the problem) then one word from: " +
          BLOCK_WHYS.join(", ") + ". Example: BLOCK IMAGE sexual",
        messages: [{ role: "user", content }],
      }),
    });
    if (!res.ok) return { verdict: "unavailable" };
    const data: any = await res.json();
    recordClaude("moderation", data);
    const verdict = ((data && data.content && data.content[0] && data.content[0].text) || "").trim().toUpperCase();
    if (verdict.indexOf("BLOCK") === 0) {
      const words = verdict.split(/\s+/);
      const part = words[1] === "TEXT" ? "text" : words[1] === "IMAGE" ? "image" : (opts.image ? "image" : "text");
      const why = (words[2] || "").toLowerCase();
      return { verdict: "blocked", part, why: BLOCK_WHYS.includes(why) ? why : "other" };
    }
    if (verdict.indexOf("OK") === 0) return { verdict: "ok" };
    return { verdict: "unavailable" };
  } catch {
    return { verdict: "unavailable" };
  }
}

// Best-effort "where is this?" for a puzzle picture that has no GPS data.
// Returns a short place name, or null when unsure / no key / on any failure.
export async function guessPlaceFromImage(image: Uint8Array): Promise<string | null> {
  const key = Bun.env.ANTHROPIC_API_KEY;
  if (!key || image.length > 4 * 1024 * 1024) return null;
  try {
    const res = await fetch(ANTHROPIC_BASE, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 30,
        system:
          "You name the place shown in a photo. If a specific landmark, venue, park, or city is clearly identifiable, " +
          "reply with just its short name (e.g. \"Golden Gate Bridge\" or \"Central Park, New York\"). " +
          "If it is not clearly identifiable, or the photo mainly shows people, reply with exactly UNKNOWN.",
        messages: [{
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: "image/jpeg", data: Buffer.from(image).toString("base64") } },
            { type: "text", text: "Where is this?" },
          ],
        }],
      }),
    });
    if (!res.ok) return null;
    const data: any = await res.json();
    recordClaude("place", data);
    const out = ((data && data.content && data.content[0] && data.content[0].text) || "").trim().replace(/^["']|["'.]$/g, "");
    if (!out || /unknown/i.test(out) || out.length > 80) return null;
    return out;
  } catch {
    return null;
  }
}


// Picks which stock voice (male or female) reads for someone who hasn't
// recorded their own yet, from their first name only. Cached per name, so
// each name costs one tiny call ever (per server start). Anything unclear
// comes back "neutral".
const nameVoiceCache = new Map<string, "male" | "female" | "neutral">();
export async function voiceGenderForName(name: string): Promise<"male" | "female" | "neutral"> {
  const first = String(name || "").trim().split(/\s+/)[0].slice(0, 40);
  if (!first) return "neutral";
  const k = first.toLowerCase();
  const hit = nameVoiceCache.get(k);
  if (hit) return hit;
  const key = Bun.env.ANTHROPIC_API_KEY;
  if (!key) return "neutral";
  let out: "male" | "female" | "neutral" = "neutral";
  try {
    const res = await fetch(ANTHROPIC_BASE, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 3,
        system: "An app reads messages aloud with a stock text-to-speech voice until the writer records their own voice. Given only a first name, answer with one word: male, female, or neutral (when the name is commonly used for both, or you can't tell). Answer only that word.",
        messages: [{ role: "user", content: first }],
      }),
    });
    if (res.ok) {
      const data: any = await res.json();
      recordClaude("voice", data);
      const t = String((data && data.content && data.content[0] && data.content[0].text) || "").trim().toLowerCase();
      out = t.startsWith("female") ? "female" : t.startsWith("male") ? "male" : "neutral";
      nameVoiceCache.set(k, out);
    }
  } catch {}
  return out;
}
