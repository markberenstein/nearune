// Vicini languages (Mark, Dec 15): each person sees the group in their own
// language. Same list as Nearune's (page.ts LANGUAGES), minus the two joke ones.
import { langCodeForName, resolveTranslation, translateViaGoogle } from "./translate";
import { uiTranslateBatch } from "./ui-translate";

export const LANG_CODES = ["en", "hi", "es", "fr", "de", "pt", "it", "zh", "ja", "ko", "ar", "fa", "ru", "bn", "pa", "gu", "mr", "ta", "te", "ur", "nl", "pl", "tr", "vi", "th", "id", "tl", "el", "he", "sv", "no", "uk", "ro", "cs", "sw"];
const ALIAS: Record<string, string> = { nb: "no", nn: "no", fil: "tl", iw: "he", in: "id" };

/** "es-MX" -> "es"; anything we don't have -> "". */
export function cleanLang(raw: unknown): string {
  const base = String(raw || "").trim().toLowerCase().split(/[-_]/)[0];
  const code = ALIAS[base] || base;
  return LANG_CODES.includes(code) ? code : "";
}
/** A Nearune person's language ("Hindi") as a code; travel and joke languages fall back to English. */
export const langFromNearune = (name: unknown) => cleanLang(langCodeForName(String(name || "")) || "");

const soon = <T>(p: Promise<T>, ms: number, late: T) => Promise.race([p.catch(() => late), new Promise<T>((r) => setTimeout(() => r(late), ms))]);

// What members wrote. Only in memory, never saved: a restart just asks again.
const said = new Map<string, string>(); // "" = already in that language
/** What a member wrote, in another language. "" = already in it, null = couldn't. */
export async function translateSaid(text: string, to: string, from: string): Promise<string | null> {
  const key = to + "::" + text;
  if (said.has(key)) return said.get(key)!;
  let out: string | null = null;
  const g = await translateViaGoogle(text, to).catch(() => ({ t: null, d: "" }));
  if (g.d && cleanLang(g.d) === to) out = "";
  else if (g.t) out = g.t;
  else if (from !== to) out = (await resolveTranslation(text, to, from)).translated || null;
  if (out === null) return null;
  if (out.trim() === text.trim()) out = "";
  if (said.size > 5000) said.clear();
  said.set(key, out);
  return out;
}

/** Short things members wrote (photo comments, notes) for one reader. Mine and empty ones are left alone. */
export async function localizeSaid(lang: string, items: { mid: string; text: string | null | undefined }[], langOf: (mid: string) => string, me: string) {
  const trs = await Promise.all(items.map((x) => (!x.text || x.mid === me ? "" : soon(translateSaid(x.text, lang, langOf(x.mid)), 6000, null))));
  return { trs: trs.map((x) => x || null), pending: trs.some((x) => x === null) };
}

/** Our own lines (never anyone's words or names) for one reader; the English stands in until a translation is ready. */
export async function localizeOwn(lang: string, lines: string[]): Promise<{ lines: string[]; pending: boolean }> {
  if (lang === "en" || !lines.length) return { lines, pending: false };
  const t = await soon(uiTranslateBatch(lines, lang), 6000, [] as string[]);
  return { lines: lines.map((x, i) => t[i] || x), pending: lines.some((_, i) => !t[i]) };
}

type Answer = { mid: string; name: string; text: string; at: string; tr?: string };
type Q = { you: string; them: string; choices: string[] };

/**
 * The question, answers and game in one person's language. Waits a few
 * seconds at most; `pending` tells the app to ask again shortly. Anything not
 * ready is shown in the original, never left out.
 */
export async function localize(lang: string, question: string, answers: Answer[] | null, langOf: (mid: string) => string, me: string, game: Q[] | null) {
  let pending = false;
  // Questions are our own wording, translated once and kept. {star} is a name
  // slot: the name itself is filled in on the phone and never sent.
  const lines = lang === "en" ? [] : [question, ...(game || []).flatMap((q) => [q.you, q.them.replace("{star}", "{0}"), ...q.choices])];
  const [words, trs] = await Promise.all([
    lines.length ? soon(uiTranslateBatch(lines, lang), 6000, [] as string[]) : Promise.resolve([] as string[]),
    Promise.all((answers || []).map((a) => (a.mid === me ? Promise.resolve("") : soon(translateSaid(a.text, lang, langOf(a.mid)), 6000, null)))),
  ]);
  const w = (i: number) => words[i] || lines[i];
  if (lines.some((_, i) => !words[i])) pending = true;
  if (trs.some((x) => x === null)) pending = true;
  return {
    question: lines.length ? w(0) : question,
    answers: answers && answers.map((a, i) => (trs[i] ? { ...a, tr: trs[i]! } : a)),
    game: game && (lines.length ? game.map((_, k) => { const o = 1 + k * 6; return { you: w(o), them: w(o + 1).replace("{0}", "{star}"), choices: [0, 1, 2, 3].map((c) => w(o + 2 + c)) }; }) : game),
    pending,
  };
}
