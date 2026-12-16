// Nearune — app wording (buttons, labels, prompts) translated by Claude with
// a glossary, instead of Google's word-by-word machine translation.
// Mark, Nov 29: a Portuguese invitee saw "está lhe esperando." (the name was
// dropped), "Quartos" (bedrooms) for Rooms and "Alteração" for Change, and
// didn't join. Every translation is kept (ui-translations.json) so the same
// line always reads the same way, and a line whose {0} name slots don't
// survive is never shown (English is shown instead).
import { readSideFile, writeSideFile } from "./storage";
import { recordClaude } from "./usage";
import { translateViaGoogle } from "./translate";

const FILE = "ui-translations.json";
// Bump to retranslate everything (v2: one consistent "you" per language; v3: "You" label).
const VER = "v3|";
const MODEL = "claude-haiku-4-5-20251001";
let cache: Record<string, string> | null = null;
let loading: Promise<Record<string, string>> | null = null;
let dirty = false;

async function load(): Promise<Record<string, string>> {
  if (cache) return cache;
  if (!loading) loading = (async () => {
    try { const t = await readSideFile(FILE); const d = t ? JSON.parse(t) : null; cache = d && typeof d === "object" ? d : {}; }
    catch { cache = {}; }
    return cache!;
  })();
  return loading;
}
setInterval(() => {
  if (!dirty || !cache) return;
  dirty = false;
  writeSideFile(FILE, JSON.stringify(cache)).catch(() => { dirty = true; });
}, 30000);

const LANG_NAMES: Record<string, string> = {
  "pt-PT": "European Portuguese (Portugal spelling and wording, not Brazilian). Address the reader as 'você' with third-person verbs and 'o seu/a sua' every time (Adicione, Prefere, Responda), never 'tu' forms",
  pt: "Brazilian Portuguese. Address the reader as 'você' every time", "pt-BR": "Brazilian Portuguese. Address the reader as 'você' every time",
  es: "Spanish (neutral, understood in Spain and Latin America). Address the reader as 'tú' every time",
  fr: "French. Address the reader as 'vous' every time", de: "German. Address the reader as 'du' every time",
  it: "Italian. Address the reader as 'tu' every time", hi: "Hindi. Address the reader as 'आप' every time",
  ar: "Arabic", zh: "Simplified Chinese", "zh-CN": "Simplified Chinese", "zh-TW": "Traditional Chinese",
  ja: "Japanese", ko: "Korean", ru: "Russian", tr: "Turkish", nl: "Dutch", pl: "Polish", uk: "Ukrainian",
  vi: "Vietnamese", th: "Thai", id: "Indonesian", tl: "Filipino (Tagalog)", fa: "Persian (Farsi)", he: "Hebrew",
  bn: "Bengali", ur: "Urdu", ta: "Tamil", te: "Telugu", mr: "Marathi", gu: "Gujarati", pa: "Punjabi",
  sv: "Swedish", no: "Norwegian", da: "Danish", fi: "Finnish", el: "Greek", sw: "Swahili", ro: "Romanian", hu: "Hungarian", cs: "Czech",
};

const SYSTEM =
  "You translate the on-screen wording of Nearune, a phone app where two people each answer one question a day " +
  "and read each other's answers in their own language. Translate each English line into natural, warm, everyday " +
  "app wording, the way a native-speaking app designer would write it.\n" +
  "Rules:\n" +
  "- Tokens like {0} and {1} are names or numbers filled in later. Keep every token exactly as written (same braces, same digit), " +
  "placed where it reads naturally. Never drop, translate or add a token.\n" +
  "- A \"room\" is the private shared space two people use (never a bedroom or physical room). Portuguese: sala/Salas; " +
  "Spanish: sala/Salas; French: salon; German: Raum; Italian: stanza condivisa → use \"stanza\".\n" +
  "- Short labels and buttons are commands or labels: \"Change\" is the verb on a button (Portuguese \"Alterar\", Spanish \"Cambiar\"), " +
  "\"Join\" is the verb, \"Not now\" is a polite dismissal.\n" +
  "- A line that is only \"You\" is a label naming the reader (it sits above their own clock): use the plain subject pronoun in the same form of address (Portuguese \"Você\", Spanish \"Tú\", French \"Vous\"), never a reflexive form like \"Si\".\n" +
  "- Some lines are from Vicini, the group version, where 3 to 6 people share a \"group\" (friends, family, or a thruple: three partners). \"Friend Group Trivia\" (FGT) is the name of its game, trivia about the members themselves: give it a natural, playful local name, and keep \"FGT\" as it is.\n" +
  "- Keep \"Nearune\", \"Vicini\" and emoji unchanged. Keep the line's ending punctuation style. Use gender-neutral wording where the language allows.\n" +
  "- Address the reader the same way in every line (the form named with the target language, or else the one form apps in that language usually use). Never mix formal and informal 'you'.\n" +
  "Reply with ONLY a JSON array of strings, the same length and order as the input array.";

function tokens(s: string): string { return (s.match(/\{\d+\}/g) || []).sort().join(","); }
function tokensOk(src: string, out: string): boolean { return tokens(src) === tokens(out); }

async function viaClaude(texts: string[], target: string): Promise<(string | null)[] | null> {
  const key = Bun.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  const lang = LANG_NAMES[target] || LANG_NAMES[target.split("-")[0]] || target;
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: MODEL, max_tokens: 4000, system: SYSTEM,
        messages: [{ role: "user", content: "Target language: " + lang + "\nLines:\n" + JSON.stringify(texts) }],
      }),
    });
    if (!res.ok) return null;
    const data: any = await res.json();
    recordClaude("ui-translate", data);
    const raw = String((data && data.content && data.content[0] && data.content[0].text) || "").trim();
    const m = raw.match(/\[[\s\S]*\]/);
    const arr = m ? JSON.parse(m[0]) : null;
    if (!Array.isArray(arr) || arr.length !== texts.length) return null;
    return arr.map((x: unknown) => (typeof x === "string" && x.trim() ? x.trim() : null));
  } catch { return null; }
}

// Returns one translation per input line; an empty string only when no
// translator answered at all (the app retries those), and the English line
// itself when a translation came back without its {0} slots.
export async function uiTranslateBatch(texts: string[], target: string): Promise<string[]> {
  const c = await load();
  const out: string[] = texts.map((s) => c[VER + target + "::" + s] || "");
  const todo: number[] = [];
  texts.forEach((s, i) => { if (!out[i] && s.trim()) todo.push(i); });
  if (!todo.length) return out;
  const fromClaude = await viaClaude(todo.map((i) => texts[i]), target);
  for (let j = 0; j < todo.length; j++) {
    const i = todo[j], src = texts[i];
    let tr = fromClaude ? fromClaude[j] : null;
    if (tr && !tokensOk(src, tr)) { console.log("[ui-translate] " + target + " dropped a name slot, retrying: " + JSON.stringify(src)); tr = null; }
    if (tr) { out[i] = tr; c[VER + target + "::" + src] = tr; dirty = true; continue; }
    // Claude unavailable or slot dropped: Google, kept only if the slots survive.
    try {
      const g = (await translateViaGoogle(src, target)).t;
      if (g && tokensOk(src, g)) out[i] = g;
      else if (g) { out[i] = src; console.log("[ui-translate] " + target + " showing English (slots lost): " + JSON.stringify(src)); }
    } catch {}
  }
  return out;
}
