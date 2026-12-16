// Vicini's "which city?" list: cities that start with what's typed so far, the
// biggest first, so "Pleas" already offers Pleasanton. Nearune's own sign-up
// keeps its list (geo.ts, /api/geo), which needs the whole name.
import { notACityName, resolveLocationInfo } from "./geo";
import { US_ABBR, regionAbbr } from "./usstates";

type Place = { name: string; admin1?: string; country?: string; country_code?: string; population?: number; feature_code?: string };
const MAX = 6;
const norm = (s: string) => (s || "").normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").trim().toLowerCase();

const seen = new Map<string, Place[]>();
async function lookup(name: string): Promise<Place[]> {
  const k = norm(name), had = seen.get(k);
  if (had) return had;
  try {
    const r = await fetch("https://geocoding-api.open-meteo.com/v1/search?count=100&language=en&format=json&name=" + encodeURIComponent(name), { signal: AbortSignal.timeout(6000) });
    if (!r.ok) return [];
    const d: any = await r.json(), all: Place[] = Array.isArray(d?.results) ? d.results : [];
    const towns = all.filter((p) => /^PPL(?![XHQW])/.test(String(p.feature_code || "")) && !/\d/.test(p.name)); // no "Paris 15"
    if (seen.size > 2000) seen.clear();
    seen.set(k, towns);
    return towns;
  } catch { return []; }
}

// What's typed after the city, as far as it's typed: "CA", "Cal", "Portugal", "US".
const inRegion = (p: Place, rest: string[]) => rest.every((x) => {
  const q = norm(x), cc = norm(p.country_code || ""), area = norm(p.admin1 || "");
  if (!q || cc === q || (q === "usa" && cc === "us") || (q === "uk" && cc === "gb")) return true;
  if (norm(regionAbbr(cc, p.admin1 || "")) === q || (cc === "us" && US_ABBR[q.toUpperCase()] === area)) return true;
  return area.startsWith(q) || norm(p.country || "").startsWith(q);
});

// "City, Region, Country", the same form the rest of sign-up reads. A region with no short form is named only to tell two apart.
function labels(list: Place[]): string[] {
  const out: string[] = [];
  for (const p of list) {
    const cc = String(p.country_code || "").toUpperCase(), ab = regionAbbr(cc, p.admin1 || "");
    const put = (region: string) => [p.name, region, cc || p.country || ""].filter(Boolean).join(", ");
    let l = put(ab);
    if (!ab && p.admin1 && out.includes(l)) l = put(p.admin1);
    if (!out.includes(l)) out.push(l);
    if (out.length >= MAX) break;
  }
  return out;
}

// Biggest first; a city with exactly the name typed goes before a slightly bigger one that only starts with it.
const bySize = (q: string) => (a: Place, b: Place) => { const n = (p: Place) => (1 + (p.population || 0)) * (norm(p.name) === q ? 3 : 1); return n(b) - n(a); };

async function starting(city: string, rest: string[]): Promise<Place[]> {
  const q = norm(city);
  if (q.length < 2) return [];
  const all = (await lookup(city)).filter((p) => inRegion(p, rest)), found = all.filter((p) => norm(p.name).startsWith(q)).sort(bySize(q));
  // Its own people's name for it: "München" is listed as Munich. Only a big city, and far bigger than anything spelled that way.
  const known = q.length < 4 ? undefined : all.filter((p) => !norm(p.name).startsWith(q)).sort(bySize(q))[0];
  return known && (known.population || 0) >= 500000 && (known.population || 0) > 20 * (found[0]?.population || 0) ? [known, ...found] : found;
}

// How many letters are wrong, missing, extra or swapped.
function slips(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}

// A slip further into the name, finished or not: "Pleasenton" and "Please" share "Pleas" with Pleasanton.
async function nearly(city: string, rest: string[]): Promise<Place[]> {
  const q = norm(city), allowed = q.length >= 8 ? 2 : 1;
  if (q.length < 5) return [];
  for (let n = Math.ceil(q.length * 0.7); n >= 3; n--) {
    const near = (await lookup(q.slice(0, n).trim())).map((p) => ({ p, off: Math.min(slips(q, norm(p.name)), slips(q, norm(p.name).slice(0, q.length))) })).filter((x) => x.off <= allowed && inRegion(x.p, rest));
    if (near.length) return near.sort((a, b) => a.off - b.off || (b.p.population || 0) - (a.p.population || 0)).map((x) => x.p);
  }
  return [];
}

/** Up to 6 cities for what's typed. `suggested`: nothing matched as typed, so these are for the likely spelling. */
export async function circlePlaces(typed: string): Promise<{ places: { label: string }[]; suggested: boolean }> {
  const q = (typed || "").trim().slice(0, 80), parts = q.split(",").map((x) => x.trim()).filter(Boolean);
  const give = (l: string[], suggested = false) => ({ places: l.map((label) => ({ label })), suggested: suggested && l.length > 0 });
  if (!parts.length || notACityName(parts[0])) return give([]); // a country's own name is not a city
  let found = await starting(parts[0], parts.slice(1));
  // No comma: "Pleasanton CA", "Lisbon Portugal".
  const words = q.split(/\s+/);
  if (!found.length && parts.length === 1 && words.length > 1) found = await starting(words.slice(0, -1).join(" "), words.slice(-1));
  if (found.length) return give(labels(found));
  if (q.length < 4) return give([]);
  found = await nearly(parts[0], parts.slice(1));
  if (found.length) return give(labels(found), true);
  // Anything else, like a nickname or another script: the same spelling help as Nearune's sign-up.
  const fixed = (await resolveLocationInfo(q).catch(() => null))?.corrected;
  if (!fixed) return give([]);
  const [city, ...rest] = fixed.split(",").map((x) => x.trim());
  return give(labels(await starting(city, rest)), true);
}
