// Nearune — top local news headline at a free-text location string, biased
// toward genuinely odd/funny stories, via Google News' public RSS search
// (no API key required — unlike weather.ts's WeatherKit path, there's
// nothing to configure here). SANDBOX EXPERIMENT: shown as a single line
// between the Today/Puzzle content and the "next question" countdown —
// see page.ts's newsLineBlock(). Real stories, with a real link, so both
// of you can actually open and laugh over the same thing — see
// topLocalStory's doc comment below for why these are tone-targeted
// rather than category-targeted. Results are cached for a while since a
// "fun local story" doesn't need to be near-real-time, and this keeps
// from hammering Google's endpoint on every client poll.
//
// A single broad "fun" query tends to return the SAME top headline for
// days at a time (Google News' top match for an evergreen query is sticky),
// which is what made the news line feel repetitive. To fix that, each day
// picks one narrow theme (see THEMES below) from a rotating list, keyed to
// the app's own day boundary (todayKeyPT — 6:30am IST, same as everywhere
// else in the app), so the query itself — not just the cache — changes
// daily and both people see a genuinely different kind of story each day.

import { todayKeyPT } from "./util";
import { recordClaude } from "./usage";
import { readSideFile, writeSideFile } from "./storage";

// near: set when the place itself had no story and this one is from a
// nearby town (e.g. Dayton, OH for Piqua, OH); the headline names that town.
export type LocalStory = { headline: string; source: string; url: string; access?: "free" | "unverified"; near?: string; nearV?: number } | null;

const newsCache = new Map<string, { at: number; value: LocalStory }>();
const NEWS_TTL = 2 * 60 * 60 * 1000; // 2 hours — news doesn't need to be fresh-by-the-minute

// These used to be CATEGORIES of event (festival, art, community) — but a
// real "art exhibit opens" or "community fundraiser" headline is usually
// a flat, press-release-style local-news item, not something to laugh
// over. Retuned to TONE words instead: things real local reporters use
// specifically for the "huh, no way" story — an escaped animal, a viral
// video, a world-record attempt — which is a much better predictor of
// something genuinely shareable than the event category was.
const THEMES: { name: string; terms: string }[] = [
  { name: "loose animal", terms: "(\"on the loose\" OR escaped OR \"spotted wandering\" OR \"roaming the streets\" OR \"chased down\")" },
  { name: "viral moment", terms: "(viral OR \"caught on camera\" OR \"caught on video\" OR \"internet can't stop\" OR \"go viral\")" },
  { name: "bizarre but true", terms: "(bizarre OR baffled OR \"you won't believe\" OR stunned OR \"left speechless\")" },
  { name: "world record", terms: "(\"world record\" OR \"guinness world records\" OR \"record attempt\" OR \"largest ever\")" },
  { name: "wacky contest", terms: "(\"wacky contest\" OR \"pie-eating\" OR \"costume contest\" OR \"weirdest\" OR \"silly olympics\")" },
  { name: "lost and found", terms: "(\"message in a bottle\" OR \"time capsule\" OR \"returned after\" OR \"lost wallet\" OR \"found after\" OR \"reunited with\")" },
  { name: "mix-up", terms: "(\"mistaken for\" OR \"wrong address\" OR \"accidentally delivered\" OR \"case of mistaken identity\" OR mix-up)" },
  { name: "oddly specific", terms: "(\"world's smallest\" OR \"world's largest\" OR \"only one of its kind\" OR \"unlike anything\")" },
  { name: "unlikely friendship", terms: "(\"unlikely friendship\" OR \"best friends\" OR adopted OR reunited) (dog OR cat OR goat OR duck OR animal)" },
  { name: "hilarious fail", terms: "(hilarious OR blooper OR \"goes wrong\" OR \"not according to plan\") -injur* -hospital*" },
];

function todaysTheme(): { name: string; terms: string } {
  const key = todayKeyPT(); // "YYYY-MM-DD"
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return THEMES[hash % THEMES.length];
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(parseInt(code, 10)));
}

function allItems(xml: string, max: number): { title: string; link: string }[] {
  const out: { title: string; link: string }[] = [];
  const re = /<item>([\s\S]*?)<\/item>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) && out.length < max) {
    const itemXml = m[1];
    const titleMatch = itemXml.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/);
    const linkMatch = itemXml.match(/<link>([\s\S]*?)<\/link>/);
    if (!titleMatch) continue;
    out.push({ title: decodeEntities(titleMatch[1].trim()), link: linkMatch ? linkMatch[1].trim() : "" });
  }
  return out;
}

// Google News throttles bursts (HTTP 503/429), which happens right after a
// restart when every cache is empty. Requests are paced one at a time, and a
// throttled one is retried after a pause.
let gnChain: Promise<unknown> = Promise.resolve();
let gnThrottledAt = 0;
function gnFetch(url: string): Promise<Response> {
  const run = async (): Promise<Response> => {
    let res = await fetch(url);
    for (const wait of [3000, 8000]) {
      if (res.status !== 503 && res.status !== 429) break;
      gnThrottledAt = Date.now();
      await new Promise((r) => setTimeout(r, wait));
      res = await fetch(url);
    }
    if (res.status === 503 || res.status === 429) gnThrottledAt = Date.now();
    await new Promise((r) => setTimeout(r, 800));
    return res;
  };
  const p = gnChain.then(run, run);
  gnChain = p.catch(() => {});
  return p;
}
// Last story found for each place, shown when a fresh search comes up empty
// (or Google is throttling) so a place is not left with nothing.
const lastGood = new Map<string, LocalStory>();

async function fetchCandidates(query: string, lang: "en" | "fr" = "en"): Promise<{ headline: string; source: string; url: string }[]> {
  try {
    const url = "https://news.google.com/rss/search?q=" + encodeURIComponent(query) + (lang === "fr" ? "&hl=fr&gl=FR&ceid=FR:fr" : "&hl=en-US&gl=US&ceid=US:en");
    const res = await gnFetch(url);
    if (!res.ok) {
      console.log("[localnews] fetch " + JSON.stringify(query) + " -> HTTP " + res.status + " " + res.statusText);
      return [];
    }
    const xml = await res.text();
    const items = allItems(xml, 12);
    // Google News titles are usually "Headline - Source" — split on the
    // LAST " - " so a hyphen inside the headline itself doesn't break it.
    return items.filter((it) => it.title).map((it) => {
      const idx = it.title.lastIndexOf(" - ");
      return { headline: idx > 0 ? it.title.slice(0, idx) : it.title, source: idx > 0 ? it.title.slice(idx + 3) : "", url: it.link };
    });
  } catch (err: any) {
    console.log("[localnews] fetch " + JSON.stringify(query) + " -> threw: " + (err && err.message ? err.message : String(err)));
    return [];
  }
}

// Grim, political, promotional or dull headlines that slip past the search
// exclusions (these are checked on the headline text itself).
// Outlets that hard-paywall or meter most articles: skip them so the story opens for everyone.
const PAYWALLED = /(chronicle|mercury news|east bay times|san jose spotlight|new york times|nytimes|wall street journal|wsj|washington post|financial times|bloomberg|the athletic|los angeles times|latimes|boston globe|newsday|telegraph|the times|economist|business insider|wired|the information|seattle times|chicago tribune|denver post|baltimore sun|orlando sentinel|sun sentinel|miami herald|tampa bay times|star tribune|dallas morning|houston chronicle|atlantic|new yorker|politico pro|barron|forbes|insider|bild|le monde|le figaro|nikkei|haaretz|jerusalem post|the hindu|hindustan times|indian express|economic times|business standard|livemint|business today|moneycontrol|firstpost|scroll\.in|the print|theprint|kyiv independent plus|deccan herald|outlook business|hindu businessline|the week|straits times|south china morning post|scmp|sydney morning herald|the age|the australian|herald sun|courier mail|globe and mail|toronto star|national post|irish times|japan times|nation media|financial express|\bmint\b)/i;
const BAD_HEADLINE = /\b(dies|died|dead|death|killed|kill|murder|shooting|shot|stabb|crash|fatal|victim|tragedy|tragic|police say|arrest|charged|sentenced|court|lawsuit|trump|biden|election|vote|senate|congress|governor|mayor says|war|attack|abuse|assault|missing|body found|overdose|obituary|lottery|powerball|stock|earnings|forecast|weather alert|weekend events|things to do|top \d+|best of|sale|coupon|deal|score|recap|playoff|vs\.?)\b/i;

// French-speaking countries whose news is mostly in French: English name ->
// French name used in the French Google News search (Mark, Dec 13).
const FR_COUNTRIES: Record<string, string> = { algeria: "Algérie", morocco: "Maroc", tunisia: "Tunisie" };
const FR_EXCLUDE = "-mort -morts -tué -décès -accident -incendie -arrestation -police";
const BAD_HEADLINE_FR = /(?<![\p{L}])(morts?|tués?|décès|décédée?|meurtre|accident|incendie|arrestation|arrêtée?s?|condamnée?s?|tribunal|procès|élections?|vote|présidente?|ministres?|guerre|attaque|agression|disparue?s?|séisme|inondations?|match|score|promo|soldes)(?![\p{L}])/iu;

// Translates a French headline into natural English for the app (Mark, Dec 13).
async function translateHeadline(headline: string, country: string): Promise<string | null> {
  const key = Bun.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 120,
        system: "Translate this French news headline into natural, plain English. Keep names of people and places. Write the country as " + country + " in English. Reply with only the English headline.",
        messages: [{ role: "user", content: headline }],
      }),
    });
    if (!res.ok) return null;
    const data: any = await res.json();
    recordClaude("news", data);
    const t = String(data?.content?.[0]?.text || "").trim().replace(/^["“]|["”]$/g, "");
    return t.length >= 15 && t.length <= 200 ? t : null;
  } catch { return null; }
}

// Asks Claude Haiku to pick the single most delightful, genuinely quirky
// story from the candidates (or none). Returns an index, or null.
// strict = must be genuinely fun; false = lightest pleasant story; "any" = the
// last resort for small towns: any everyday local story that isn't grim.
async function pickQuirkiest(place: string, headlines: string[], strict: boolean | "any" = true): Promise<number | null> {
  const key = Bun.env.ANTHROPIC_API_KEY;
  if (!key || headlines.length === 0) return null;
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 10,
        system:
          "You pick one news headline for two people who live far apart to smile over together. " +
          "Choose the headline that is funniest: absurd, deadpan, delightfully odd or a charming local mishap, with a wink of humor. Prefer humor over merely sweet; heartwarming is the tiebreaker. It must be about something that actually happened near " + place + ". " +
          "It must be in " + place + " itself: if the headline or the outlet suggests a different city with the same name (for example Fremont, Washington versus Fremont, California) or a city far from " + place + ", do not choose it. If no headline is clearly from " + place + ", reply NONE. " +
          "It must be lighthearted and safe: no death, injury, crime, politics, disasters, ads, listicles, sports results or weather alerts. " +
          (strict === "any"
            ? "Nothing fun turned up today, so the bar is lower: everyday community news is fine (a new shop, a school or library event, a local team, a town project). Still never grim, political, crime, a disaster or an ad. Reply with only the number of the most pleasant headline, or NONE only if every headline is grim, political or an ad, or none is clearly from " + place + "."
            : strict
            ? "Reply with only the number of the best headline, or NONE if none is genuinely fun or clearly from " + place + "."
            : "Reply with only the number of the lightest, most pleasant headline. Reply NONE if every headline is grim, political or an ad, or if none is clearly from " + place + "."),
        messages: [{ role: "user", content: headlines.map((h, i) => (i + 1) + ". " + h).join("\n") }],
      }),
    });
    if (!res.ok) return null;
    const data: any = await res.json();
    recordClaude("news", data);
    const text = String(data?.content?.[0]?.text || "").trim();
    const n = parseInt(text, 10);
    const ok = Number.isFinite(n) && n >= 1 && n <= headlines.length;
    // Mark, Dec 13: log what the picker turned down, so an empty place can be
    // explained from the logs instead of guessed at.
    if (!ok) console.log("[localnews] picker said NONE for " + place + " (" + (strict === "any" ? "any" : strict ? "strict" : "light") + "): " + headlines.slice(0, 12).map((h) => JSON.stringify(h.slice(0, 90))).join(" | "));
    return ok ? n - 1 : null;
  } catch { return null; }
}


// Opens the story link the way a reader would and says whether it looks free.
// "paywalled" = the page blocks readers or carries paywall markers; "unverified" =
// the link could not be resolved (Google News links often hand off with
// JavaScript), which is accepted but reported as such on the admin page.
async function checkArticleAccess(url: string): Promise<"free" | "paywalled" | "unverified"> {
  if (!url) return "unverified";
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 7000);
    const res = await fetch(url, {
      redirect: "follow",
      signal: ctl.signal,
      headers: {
        "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
        "accept": "text/html,application/xhtml+xml",
        "accept-language": "en-US,en;q=0.9",
      },
    });
    clearTimeout(timer);
    const finalUrl = res.url || url;
    let host = "";
    try { host = new URL(finalUrl).hostname; } catch {}
    if (/(^|\.)(news|consent)\.google\.com$/.test(host)) return "unverified";
    if (PAYWALLED.test(host)) return "paywalled";
    if ([401, 402, 403, 451].includes(res.status)) return "paywalled";
    if (!res.ok) return "unverified";
    const html = (await res.text()).slice(0, 400000);
    if (/"isAccessibleForFree"\s*:\s*(false|"false")/i.test(html)) return "paywalled";
    if (/(subscribe to (continue|read|unlock)|subscription (is )?required|already a subscriber|sign in to (continue|read)|log in to (continue|read)|register to (continue|read)|premium (content|article|story)|unlock (this|the) (article|story)|you have reached your (free|monthly)|paywall)/i.test(html)) return "paywalled";
    return "free";
  } catch {
    return "unverified";
  }
}

// Headlines already shown per place, so the same story never repeats. Kept in
// storage (not just memory) because a restart used to empty it and the same
// story came back; "daily" pins one story per place per day.
const seenStories = new Map<string, string[]>();
// Nearby towns per place (asked once, then saved): where to look when the
// place itself has no quirky story.
const nearbyCache = new Map<string, string[]>();
const dailyPick = new Map<string, NonNullable<LocalStory>>();
const NEWS_STATE_KEY = "localnews-state.json";
let newsStateLoaded: Promise<void> | null = null;

function loadNewsState(): Promise<void> {
  if (!newsStateLoaded) {
    newsStateLoaded = (async () => {
      try {
        const raw = await readSideFile(NEWS_STATE_KEY);
        if (!raw) return;
        const data = JSON.parse(raw);
        for (const [k, v] of Object.entries(data.seen || {})) seenStories.set(k, v as string[]);
        for (const [k, v] of Object.entries(data.daily || {})) dailyPick.set(k, v as NonNullable<LocalStory>);
        for (const [k, v] of Object.entries(data.nearby || {})) if (Array.isArray(v)) nearbyCache.set(k, v as string[]);
      } catch (err: any) {
        console.log("[localnews] could not load saved state: " + (err && err.message ? err.message : String(err)));
      }
    })();
  }
  return newsStateLoaded;
}

async function saveNewsState(): Promise<void> {
  try {
    // Keep the last 10 days of picks for every place (a count cap of 60 kept
    // well under a day once there were many places, so the 3-day fallback and
    // the daily check's "has this place had news lately" lost their history).
    const cutoff = new Date(Date.parse(todayKeyPT() + "T12:00:00Z") - 10 * 864e5).toISOString().slice(0, 10);
    const keep = [...dailyPick.keys()].filter((k) => k.slice(0, 10) >= cutoff);
    const daily: Record<string, unknown> = {};
    for (const k of keep) daily[k] = dailyPick.get(k);
    await writeSideFile(NEWS_STATE_KEY, JSON.stringify({ seen: Object.fromEntries(seenStories), daily, nearby: Object.fromEntries(nearbyCache) }));
  } catch (err: any) {
    console.log("[localnews] could not save state: " + (err && err.message ? err.message : String(err)));
  }
}

const STOP = new Set("with from that this have been will into over after about their they them than then what when where which while would could should says said just more most some very also only"
  .split(" "));
function keyWords(h: string): Set<string> {
  return new Set(
    h.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/)
      .filter((w) => w.length > 3 && !STOP.has(w))
      .map((w) => w.replace(/(ing|ed|es|s)$/, ""))
  );
}
// The same news reworded by another outlet still counts as already seen.
function alreadySeen(headline: string, seen: string[]): boolean {
  if (seen.includes(headline)) return true;
  const a = keyWords(headline);
  for (const old of seen) {
    const b = keyWords(old);
    let shared = 0;
    for (const w of a) if (b.has(w)) shared++;
    if (shared >= 3 && shared / Math.min(a.size, b.size) >= 0.5) return true;
  }
  return false;
}

// Place check for stories. US_STATES pairs each state's abbreviation with its
// name, so a loose-tier search for "Fremont, CA" can require the state.
const US_STATES: [string, string][] = "AL Alabama,AK Alaska,AZ Arizona,AR Arkansas,CA California,CO Colorado,CT Connecticut,DE Delaware,DC District of Columbia,FL Florida,GA Georgia,HI Hawaii,ID Idaho,IL Illinois,IN Indiana,IA Iowa,KS Kansas,KY Kentucky,LA Louisiana,ME Maine,MD Maryland,MA Massachusetts,MI Michigan,MN Minnesota,MS Mississippi,MO Missouri,MT Montana,NE Nebraska,NV Nevada,NH New Hampshire,NJ New Jersey,NM New Mexico,NY New York,NC North Carolina,ND North Dakota,OH Ohio,OK Oklahoma,OR Oregon,PA Pennsylvania,RI Rhode Island,SC South Carolina,SD South Dakota,TN Tennessee,TX Texas,UT Utah,VT Vermont,VA Virginia,WA Washington,WV West Virginia,WI Wisconsin,WY Wyoming"
  .split(",")
  .map((s) => {
    const i = s.indexOf(" ");
    return [s.slice(0, i), s.slice(i + 1)] as [string, string];
  });

// The city as a whole word. "St."/"Saint" match each other, words may be
// joined by a space or hyphen, and a trailing period on a word is ignored.
function cityPattern(city: string): RegExp {
  const words = city
    .split(/\s+/)
    .filter(Boolean)
    .map((w) =>
      /^(st|saint)\.?$/i.test(w)
        ? "(?:st\\.?|saint)"
        : w.replace(/\.$/, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    );
  return new RegExp("(?<![\\p{L}\\p{N}])" + words.join("[\\s-]+") + "(?![\\p{L}\\p{N}])", "iu");
}

// The US state in a "City, State, Country" label, or null (Delhi, London, UK).
function usStateOf(location: string): [string, string] | null {
  const region = location.split(",").slice(1).join(" ");
  const byAbbr = US_STATES.find(([abbr]) => region.split(/[\s,]+/).includes(abbr));
  if (byAbbr) return byAbbr;
  const lower = region.toLowerCase();
  // Longest name first, so "West Virginia" is not read as "Virginia".
  return [...US_STATES].sort((a, b) => b[1].length - a[1].length).find(([, name]) => lower.includes(name.toLowerCase())) || null;
}

function stateInText(st: [string, string], text: string): boolean {
  const [abbr, name] = st;
  return new RegExp("(?<!\\p{L})" + abbr + "(?!\\p{L})", "u").test(text) ||
    new RegExp("(?<!\\p{L})" + name + "(?!\\p{L})", "iu").test(text);
}

// Whether a story is about the place. Every tier needs the city as a whole
// word in the headline or outlet. Loose tiers also need the state (abbreviation
// or name) when the place has one. Places without a US state use the city alone.
export function namesPlace(story: { headline: string; source: string }, location: string, loose: boolean): boolean {
  const city = location.split(",")[0].trim();
  if (!city) return false;
  const text = story.headline + " | " + (story.source || "");
  if (!cityPattern(city).test(text)) return false;
  const st = usStateOf(location);
  return !loose || !st || stateInText(st, text);
}

// A story fits a place if it names the place, or (for a nearby pick) names
// the nearby town it was found for.
export function storyFits(story: { headline: string; source: string; near?: string }, location: string): boolean {
  return namesPlace(story, location, false) || (!!story.near && namesPlace(story, story.near, false));
}

// Up to 5 nearby towns with their own local news, biggest or closest first,
// as "City, ST" (US) or "City, Country". Asked of Claude once per place and
// saved, since nearby towns don't change.
async function nearbyPlaces(place: string): Promise<string[]> {
  // "v3:" = the 3-4 town list (older saved lists are asked again once).
  const cacheKey = "v3:" + place;
  const hit = nearbyCache.get(cacheKey);
  if (hit) return hit;
  const key = Bun.env.ANTHROPIC_API_KEY;
  if (!key) return [];
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 120,
        system:
          "You list nearby towns for a local news search. Given a place, reply with a JSON array of 3 to 4 real towns or cities within about 40 miles (65 km) of it " +
          "that have their own local news coverage, closest or biggest first. Never repeat the place itself. Format each as \"City, ST\" for the US (two-letter state) " +
          "or \"City, Country\" elsewhere. Reply with only the JSON array.",
        messages: [{ role: "user", content: place }],
      }),
    });
    if (!res.ok) return [];
    const data: any = await res.json();
    recordClaude("news", data);
    const text = String(data?.content?.[0]?.text || "");
    const m = text.match(/\[[\s\S]*\]/);
    const arr = m ? JSON.parse(m[0]) : [];
    const self = place.split(",")[0].trim().toLowerCase();
    const list = (Array.isArray(arr) ? arr : [])
      .filter((x: any) => typeof x === "string" && x.includes(",") && x.length < 60 && x.split(",")[0].trim().toLowerCase() !== self)
      .slice(0, 4);
    nearbyCache.set(cacheKey, list);
    console.log("[localnews] nearby for " + place + ": " + (list.join("; ") || "none"));
    return list;
  } catch { return []; }
}

// The closest big city to a place (a metro with plenty of local news), the
// last stop when neither the town nor its neighbors have a story. Empty when
// the place is itself a big city. Asked of Claude once per place and saved.
async function nearestBigCity(place: string): Promise<string> {
  const cacheKey = "big1:" + place;
  const hit = nearbyCache.get(cacheKey);
  if (hit) return hit[0] || "";
  const key = Bun.env.ANTHROPIC_API_KEY;
  if (!key) return "";
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 30,
        system:
          "Given a place, name the closest big city to it: a major metro area with several local news outlets (for example Dayton, OH for Piqua, OH, or San Francisco, CA for San Mateo, CA). " +
          "Format as \"City, ST\" for the US (two-letter state) or \"City, Country\" elsewhere. If the place is itself a big city, reply NONE. Reply with only the city or NONE.",
        messages: [{ role: "user", content: place }],
      }),
    });
    if (!res.ok) return "";
    const data: any = await res.json();
    recordClaude("news", data);
    const text = String(data?.content?.[0]?.text || "").trim().replace(/^"|"$/g, "");
    const self = place.split(",")[0].trim().toLowerCase();
    const big = /^none$/i.test(text) || !text.includes(",") || text.length > 60 || text.split(",")[0].trim().toLowerCase() === self ? "" : text;
    nearbyCache.set(cacheKey, big ? [big] : []);
    console.log("[localnews] nearest big city for " + place + ": " + (big || "none (is one)"));
    return big;
  } catch { return ""; }
}

// Excluded so a story merely mentioning "event" or "festival" in passing
// (a shooting AT an event, a crash NEAR a festival) can't sneak through —
// Google News search supports "-" exclusion the same way its web search does.
const EXCLUDE_TERMS =
  "-crime -shooting -shot -killed -dead -death -died -murder -stabbing " +
  "-robbery -arrest -arrested -crash -accident -fire -explosion -war " +
  "-attack -assault -abuse -scandal -lawsuit -controversy -protest " +
  "-flood -disaster -storm -outage -layoffs -bankruptcy -indicted -trial " +
  "-fossil -fossils -archaeolog* -archeolog* -dinosaur -excavat* -unearthed -ancient -skeleton -bones -remains -discovery -discovered -scientists -researchers -paleontolog*";

// Google ignores search words past about 32, so the nearby-town and
// big-city searches use this short list (BAD_HEADLINE and Claude screen the
// rest) instead of the long EXCLUDE_TERMS.
const SHORT_EXCLUDE = "-killed -dead -death -shooting -crash -fire -arrest -police";

// Top local story for a free-text location, biased toward genuinely odd
// or funny stories using today's single rotating TONE theme (see
// THEMES/todaysTheme above) rather than an event category — a tone word
// like "viral" or "on the loose" is a much better filter for "something
// to laugh over together" than a category like "festival" or "art",
// which mostly surfaces flat, press-release-style local news instead.
// Unlike the weather/weatherkit path, there's no looser fallback query
// here on purpose: if nothing genuinely on-theme turns up, this returns
// null (no story shown that day) rather than falling back to an
// unfiltered "top local headline", which would defeat the point.
// How many of the last `days` days (before today) this place had a story.
// 0 means a place with little local news (Ain Kercha, Algeria), where an
// empty day is normal; the daily check treats that as a note, not a failure.
export async function storyDaysRecently(location: string, days = 7): Promise<number> {
  const q = (location || "").trim();
  if (!q) return 0;
  await loadNewsState();
  let n = 0;
  for (let d = 1; d <= days; d++) {
    const day = new Date(Date.parse(todayKeyPT() + "T12:00:00Z") - d * 864e5).toISOString().slice(0, 10);
    if (dailyPick.has(day + "|" + q)) n++;
  }
  return n;
}

export async function topLocalStory(location: string): Promise<LocalStory> {
  const q = (location || "").trim();
  if (!q) return null;
  await loadNewsState();
  const theme = todaysTheme();
  const dayKey = todayKeyPT() + "|" + q;
  const pinned = dailyPick.get(dayKey);
  // nearV 2 = nearby pick under the strict humor bar; first-version nearby
  // picks (event listings) are dropped and searched again.
  const oldNearby = (st: NonNullable<LocalStory>) => !!st.near && st.nearV !== 2;
  if (pinned && storyFits(pinned, q) && !oldNearby(pinned)) return pinned;
  if (pinned) {
    // A pin saved before the place filter (or from a bad search) must still name the place.
    console.log("[localnews] dropped pinned story for " + q + ": place not named");
    dailyPick.delete(dayKey);
  }
  // Cache key includes the date + theme so a cache entry can never survive
  // across the app's day boundary and serve yesterday's story.
  const cacheKey = todayKeyPT() + "|" + theme.name + "|" + q;
  const cached = newsCache.get(cacheKey);
  if (cached && Date.now() - cached.at < NEWS_TTL && (!cached.value || (storyFits(cached.value, q) && !oldNearby(cached.value)))) return cached.value;
  const seen = seenStories.get(q) || [];
  let value: LocalStory = null;
  const idx = THEMES.findIndex((t) => t.name === theme.name);
  const city = q.split(",")[0].trim() || q;
  // Keep the state/region with the city so "Fremont, CA" never matches Fremont, WA.
  const region = q.split(",").slice(1).join(" ").trim();
  const cityRegion = region ? '"' + city + '" ' + region : '"' + city + '"';
  // Tiers, strictest first, so every place still gets a story most days:
  // today's theme, a second theme, then looser "quirky" searches that go back
  // a month and use just the city name (a long "City, State, Country" label
  // rarely matches headlines). Looser tiers let Claude settle for the
  // lightest pleasant story rather than demanding a laugh.
  const tiers: { query: string; strict: boolean }[] = [
    { query: q + " " + theme.terms + " " + EXCLUDE_TERMS + " when:14d", strict: true },
    { query: q + " " + THEMES[(idx + 3) % THEMES.length].terms + " " + EXCLUDE_TERMS + " when:14d", strict: true },
    { query: cityRegion + " (viral OR quirky OR unusual OR funny OR bizarre OR heartwarming OR adorable) " + EXCLUDE_TERMS + " when:30d", strict: false },
    { query: cityRegion + " (festival OR tradition OR \"local favorite\" OR \"first-ever\" OR unveils OR celebrates) " + EXCLUDE_TERMS + " when:30d", strict: false },
  ];
  let tierNo = 0;
  for (let ti = 0; ti < tiers.length; ti++) {
    const tier = tiers[ti];
    const cands = (await fetchCandidates(tier.query))
      .filter((c) => !BAD_HEADLINE.test(c.headline) && !PAYWALLED.test(c.source) && !PAYWALLED.test(c.url) && c.headline.length >= 25 && !alreadySeen(c.headline, seen) && namesPlace(c, q, !tier.strict));
    // Pick the best story, open it, and if it turns out to be paywalled drop it and
    // pick again (up to 3 tries per tier) so a story nobody can read is never shown.
    let pool = cands;
    for (let attempt = 0; attempt < 3 && pool.length; attempt++) {
      let pick: number | null;
      if (!Bun.env.ANTHROPIC_API_KEY) pick = 0; // No Claude key: take the first candidate.
      else pick = await pickQuirkiest(q, pool.map((c) => c.headline + (c.source ? " [" + c.source + "]" : "")), tier.strict);
      if (pick === null) break; // Claude said NONE: move to the next tier.
      const cand = pool[pick];
      const access = await checkArticleAccess(cand.url);
      if (access === "paywalled") {
        console.log("[localnews] " + q + " -> skipped paywalled story " + JSON.stringify(cand.headline) + " [" + cand.source + "]");
        pool = pool.filter((_, i) => i !== pick);
        continue;
      }
      value = { ...cand, access };
      break;
    }
    if (value) {
      tierNo = ti + 1;
      break;
    }
  }
  // Nothing named the place itself: try a few nearby towns (the story then
  // says "from Dayton" in the app). Held to the strict humor bar: only
  // genuinely quirky or viral stories, no event listings or promotions, and
  // Claude may say NONE (then no story is shown that day).
  if (!value) {
    const near = await nearbyPlaces(q);
    for (let ni = 0; ni < near.length && !value; ni++) {
      const n = near[ni];
      const nCity = n.split(",")[0].trim();
      const nRegion = n.split(",").slice(1).join(" ").trim();
      const nq = (nRegion ? '"' + nCity + '" ' + nRegion : '"' + nCity + '"') + " (viral OR quirky OR bizarre OR hilarious OR weirdest OR \"caught on camera\" OR \"on the loose\" OR \"world record\") " + SHORT_EXCLUDE + " -festival -event when:30d";
      let pool = (await fetchCandidates(nq))
        .filter((c) => !BAD_HEADLINE.test(c.headline) && !PAYWALLED.test(c.source) && !PAYWALLED.test(c.url) && c.headline.length >= 25 && !alreadySeen(c.headline, seen) && namesPlace(c, n, true));
      for (let attempt = 0; attempt < 3 && pool.length; attempt++) {
        if (!Bun.env.ANTHROPIC_API_KEY) break; // Without Claude there's no way to judge "quirky": skip nearby.
        const pick = await pickQuirkiest(n, pool.map((c) => c.headline + (c.source ? " [" + c.source + "]" : "")), true);
        if (pick === null) break;
        const cand = pool[pick];
        const access = await checkArticleAccess(cand.url);
        if (access === "paywalled") { pool = pool.filter((_, i) => i !== pick); continue; }
        value = { ...cand, access, near: n, nearV: 2 };
        tierNo = tiers.length + 1 + ni;
        break;
      }
    }
  }
  // Last stop: the closest big city (Dayton for Piqua). A big city always
  // has news, so after the strict quirky bar, a lighter pleasant story is
  // allowed too. Shown as "from Dayton", like the nearby towns.
  if (!value) {
    const big = await nearestBigCity(q);
    if (big && Bun.env.ANTHROPIC_API_KEY) {
      const bCity = big.split(",")[0].trim();
      const bRegion = big.split(",").slice(1).join(" ").trim();
      const bName = bRegion ? '"' + bCity + '" ' + bRegion : '"' + bCity + '"';
      // Google ignores search words past about 32, so these queries stay
      // short (a few key exclusions; BAD_HEADLINE and Claude screen the
      // rest). The last one is simply the city's recent news, from which
      // Claude picks the lightest, most pleasant story, so a big city
      // always yields something.
      const bigTiers: { query: string; strict: boolean }[] = [
        { query: bName + " (viral OR quirky OR bizarre OR hilarious OR weirdest OR \"world record\") " + SHORT_EXCLUDE + " when:30d", strict: true },
        { query: bName + " (quirky OR unusual OR funny OR heartwarming OR adorable OR \"first-ever\") " + SHORT_EXCLUDE + " when:30d", strict: false },
        { query: bName + " " + SHORT_EXCLUDE + " when:7d", strict: false },
      ];
      for (let bi = 0; bi < bigTiers.length && !value; bi++) {
        const raw = await fetchCandidates(bigTiers[bi].query);
        let pool = raw
          .filter((c) => !BAD_HEADLINE.test(c.headline) && !PAYWALLED.test(c.source) && !PAYWALLED.test(c.url) && c.headline.length >= 25 && !alreadySeen(c.headline, seen) && namesPlace(c, big, false));
        console.log("[localnews] " + q + " big city " + big + " step " + (bi + 1) + ": " + raw.length + " found, " + pool.length + " usable");
        for (let attempt = 0; attempt < 3 && pool.length; attempt++) {
          const pick = await pickQuirkiest(big, pool.map((c) => c.headline + (c.source ? " [" + c.source + "]" : "")), bigTiers[bi].strict);
          if (pick === null) { console.log("[localnews] " + q + " big city step " + (bi + 1) + ": Claude found none light enough"); break; }
          const cand = pool[pick];
          const access = await checkArticleAccess(cand.url);
          if (access === "paywalled") { pool = pool.filter((_, i) => i !== pick); continue; }
          value = { ...cand, access, near: big, nearV: 2 };
          tierNo = 90 + bi;
          break;
        }
      }
      // Very last resort, so a small town is never left with no story: from
      // the big city's last week of news, any pleasant everyday story.
      if (!value) {
        const raw = await fetchCandidates(bName + " " + SHORT_EXCLUDE + " when:7d");
        let pool = raw.filter((c) => !BAD_HEADLINE.test(c.headline) && !PAYWALLED.test(c.source) && !PAYWALLED.test(c.url) && c.headline.length >= 25 && !alreadySeen(c.headline, seen) && namesPlace(c, big, false));
        for (let attempt = 0; attempt < 3 && pool.length; attempt++) {
          const pick = await pickQuirkiest(big, pool.map((c) => c.headline + (c.source ? " [" + c.source + "]" : "")), "any");
          if (pick === null) { console.log("[localnews] " + q + " big city last resort: none usable"); break; }
          const cand = pool[pick];
          const access = await checkArticleAccess(cand.url);
          if (access === "paywalled") { pool = pool.filter((_, i) => i !== pick); continue; }
          value = { ...cand, access, near: big, nearV: 2 };
          tierNo = 99;
          console.log("[localnews] " + q + " -> no fun story today, used a pleasant everyday story from " + big);
          break;
        }
      }
    }
  }
  // US places only, after the big city also came up empty (Mark, Dec 6:
  // Piqua, Ohio had no story even from Dayton): a light story from anywhere
  // in the state, shown as "from Ohio". Same safety screens as above.
  const usSt = usStateOf(q);
  if (!value && usSt && Bun.env.ANTHROPIC_API_KEY) {
    const stName = usSt[1];
    const stTiers: { query: string; strict: boolean | "any" }[] = [
      { query: '"' + stName + '" (quirky OR unusual OR funny OR heartwarming OR adorable OR "first-ever") ' + SHORT_EXCLUDE + " when:14d", strict: false },
      { query: '"' + stName + '" (festival OR celebrates OR unveils OR "local favorite" OR tradition) ' + SHORT_EXCLUDE + " when:14d", strict: "any" },
    ];
    for (let si = 0; si < stTiers.length && !value; si++) {
      const raw = await fetchCandidates(stTiers[si].query);
      let pool = raw.filter((c) => !BAD_HEADLINE.test(c.headline) && !PAYWALLED.test(c.source) && !PAYWALLED.test(c.url) && c.headline.length >= 25 && !alreadySeen(c.headline, seen) && namesPlace(c, stName, false));
      console.log("[localnews] " + q + " state " + stName + " step " + (si + 1) + ": " + raw.length + " found, " + pool.length + " usable");
      for (let attempt = 0; attempt < 3 && pool.length; attempt++) {
        const pick = await pickQuirkiest(stName, pool.map((c) => c.headline + (c.source ? " [" + c.source + "]" : "")), stTiers[si].strict);
        if (pick === null) break;
        const cand = pool[pick];
        const access = await checkArticleAccess(cand.url);
        if (access === "paywalled") { pool = pool.filter((_, i) => i !== pick); continue; }
        value = { ...cand, access, near: stName, nearV: 2 };
        tierNo = 110 + si;
        break;
      }
    }
  }
  // Outside the US, after the big city also came up empty (Mark, Dec 10:
  // Maseru, Lesotho had no story on 10 daily checks; Johannesburg's stories
  // were all too heavy): a light story from anywhere in the country, shown as
  // "from Lesotho", like the US state step above. Same safety screens.
  const country = q.split(",").length > 1 ? q.split(",").slice(-1)[0].trim() : "";
  if (!value && !usSt && country && country.toLowerCase() !== city.toLowerCase() && Bun.env.ANTHROPIC_API_KEY) {
    const coTiers: { query: string; strict: boolean | "any" }[] = [
      { query: '"' + country + '" (quirky OR unusual OR funny OR heartwarming OR adorable OR "first-ever") ' + SHORT_EXCLUDE + " when:14d", strict: false },
      { query: '"' + country + '" (festival OR celebrates OR unveils OR tradition OR wins OR award) ' + SHORT_EXCLUDE + " when:14d", strict: "any" },
      { query: '"' + country + '" ' + SHORT_EXCLUDE + " when:7d", strict: "any" },
      // Mark, Dec 13: Ain Kercha, Algeria got 30 headlines a day from the steps
      // above, nearly all politics and football, so Claude passed on every one.
      // Culture, food and travel news is what's left that's light.
      { query: '"' + country + '" (culture OR heritage OR cuisine OR food OR music OR museum OR tourism OR travel OR animals OR wildlife) ' + SHORT_EXCLUDE + " when:30d", strict: "any" },
    ];
    for (let ci = 0; ci < coTiers.length && !value; ci++) {
      const raw = await fetchCandidates(coTiers[ci].query);
      let pool = raw.filter((c) => !BAD_HEADLINE.test(c.headline) && !PAYWALLED.test(c.source) && !PAYWALLED.test(c.url) && c.headline.length >= 25 && !alreadySeen(c.headline, seen) && namesPlace(c, country, false));
      console.log("[localnews] " + q + " country " + country + " step " + (ci + 1) + ": " + raw.length + " found, " + pool.length + " usable");
      for (let attempt = 0; attempt < 3 && pool.length; attempt++) {
        const pick = await pickQuirkiest(country, pool.map((c) => c.headline + (c.source ? " [" + c.source + "]" : "")), coTiers[ci].strict);
        if (pick === null) { console.log("[localnews] " + q + " country step " + (ci + 1) + ": Claude found none light enough"); break; }
        const cand = pool[pick];
        const access = await checkArticleAccess(cand.url);
        if (access === "paywalled") { pool = pool.filter((_, i) => i !== pick); continue; }
        value = { ...cand, access, near: country, nearV: 2 };
        tierNo = 120 + ci;
        break;
      }
    }
  }
  // French-speaking countries, after the English country search also came up
  // empty (Mark, Dec 13: Ain Kercha, Algeria). Most of their press is in French,
  // so the English search finds only heavy national news. Search the French
  // edition of Google News, then show the pick translated into English, with
  // "in French" after the outlet's name.
  const frName = FR_COUNTRIES[country.toLowerCase()];
  if (!value && !usSt && frName && Bun.env.ANTHROPIC_API_KEY) {
    const frTiers: { query: string; strict: boolean | "any" }[] = [
      { query: '"' + frName + '" (insolite OR étonnant OR drôle OR adorable OR record OR "première fois") ' + FR_EXCLUDE + " when:14d", strict: false },
      { query: '"' + frName + '" (culture OR patrimoine OR cuisine OR musique OR musée OR tourisme OR festival OR animaux) ' + FR_EXCLUDE + " when:30d", strict: "any" },
    ];
    for (let fi = 0; fi < frTiers.length && !value; fi++) {
      const raw = await fetchCandidates(frTiers[fi].query, "fr");
      let pool = raw.filter((c) => !BAD_HEADLINE_FR.test(c.headline) && !PAYWALLED.test(c.source) && !PAYWALLED.test(c.url) && c.headline.length >= 25 && !alreadySeen(c.headline, seen) && namesPlace(c, frName, false));
      console.log("[localnews] " + q + " French " + frName + " step " + (fi + 1) + ": " + raw.length + " found, " + pool.length + " usable");
      for (let attempt = 0; attempt < 3 && pool.length; attempt++) {
        const pick = await pickQuirkiest(country, pool.map((c) => c.headline + (c.source ? " [" + c.source + "]" : "")), frTiers[fi].strict);
        if (pick === null) break;
        const cand = pool[pick];
        const en = await translateHeadline(cand.headline, country);
        // The English headline must still name the country (the app checks that).
        if (!en || !namesPlace({ headline: en, source: "" }, country, false)) { pool = pool.filter((_, i) => i !== pick); continue; }
        const access = await checkArticleAccess(cand.url);
        if (access === "paywalled") { pool = pool.filter((_, i) => i !== pick); continue; }
        value = { headline: en, source: (cand.source ? cand.source + " · " : "") + "in French", url: cand.url, access, near: country, nearV: 2 };
        tierNo = 130 + fi;
        break;
      }
    }
  }
  console.log(
    "[localnews] " + q + " (theme=" + theme.name + ", tier=" + (value ? tierNo : 0) + ") -> " +
    (value ? "ok: " + JSON.stringify(value.headline) + " [" + value.source + "]" + (value.near ? " (nearby: " + value.near + ")" : "") : "no on-theme story found")
  );
  if (value) {
    seenStories.set(q, [...seen, value.headline].slice(-60));
    lastGood.set(q, value);
    dailyPick.set(dayKey, value);
    await saveNewsState();
  }
  const throttled = Date.now() - gnThrottledAt < 2 * 60 * 1000;
  // lastGood lives in memory, so a restart (any deploy) used to forget it and a
  // hard place went blank (Mark, Dec 13: Ain Kercha had Dec 12's story, but not
  // after the restart). Fall back to this place's saved pick from the last 3 days.
  let good = lastGood.get(q);
  if (!good) {
    const days = [1, 2, 3].map((d) => new Date(Date.parse(todayKeyPT() + "T12:00:00Z") - d * 864e5).toISOString().slice(0, 10));
    for (const d of days) { const p = dailyPick.get(d + "|" + q); if (p) { good = p; break; } }
  }
  if (!value && good && storyFits(good, q) && !oldNearby(good)) {
    // Fresh search found nothing (or was throttled): keep showing the last good story.
    value = good;
    console.log("[localnews] " + q + " -> reusing last good story" + (throttled ? " (Google throttled)" : ""));
  }
  // A miss is only cached briefly so a later open (or the daily check) retries:
  // 10 minutes normally, about a minute when Google was throttling.
  newsCache.set(cacheKey, { at: value ? Date.now() : Date.now() - NEWS_TTL + (throttled ? 60 : 600) * 1000, value });
  return value;
}
