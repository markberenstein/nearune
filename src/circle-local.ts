// Vicini's Local page: the quirky local story, popular music and popular
// movies near each member. All three come from Nearune's own lookups and
// caches (localnews.ts, music.ts, movies.ts).
import { topLocalStory, type LocalStory } from "./localnews";
import { topSongs, type MusicChart } from "./music";
import { topMovies, type MovieChart } from "./movies";
import { translateSaid } from "./circle-lang";
import { HttpErr, get, type Ctx, type Result } from "./circle-http";
import { rateLimit } from "./rate-limit";
import { connectedCard } from "./circle-connect";

const WAIT_MS = 2500; // like weatherOf in circle.ts

// Two members in one city, or a phone asking again while the first lookup is
// still running, share that lookup (a story pick is a paid call).
const running = new Map<string, Promise<unknown>>();
function shared<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const cur = running.get(key) as Promise<T> | undefined;
  if (cur) return cur;
  const p = fn().finally(() => running.delete(key));
  running.set(key, p);
  return p;
}
const LATE = Symbol("late");
async function inTime<T>(p: Promise<T>): Promise<T | null | typeof LATE> {
  return Promise.race([p.catch(() => null), new Promise<typeof LATE>((r) => setTimeout(() => r(LATE), WAIT_MS))]);
}

/** One place. `pending`: something is still loading, ask again in a few seconds. */
async function nearPlace(location: string, lang: string, origin: string) {
  const [s, m, v] = await Promise.all([
    inTime<LocalStory>(shared("story|" + location, () => topLocalStory(location))),
    inTime<MusicChart>(shared("music|" + location, () => topSongs(location, 5))),
    inTime<MovieChart>(shared("movies|" + location, () => topMovies(location, 5))),
  ]);
  let pending = s === LATE || m === LATE || v === LATE;
  const story = s === LATE ? null : s;
  let tr = "";
  if (story) {
    const t = await inTime(shared("tr|" + lang + "|" + story.headline, () => translateSaid(story.headline, lang, "en")));
    if (typeof t === "string") tr = t; else pending = true;
  }
  return {
    pending,
    story: story ? { headline: tr || story.headline, original: tr ? story.headline : null, source: story.source, url: story.url, near: story.near || null } : null,
    music: m === LATE || !m ? [] : m.map((x) => ({ ...x, previewUrl: x.previewUrl && x.previewUrl.startsWith("/") ? origin + x.previewUrl : x.previewUrl })),
    movies: v === LATE || !v ? [] : v,
  };
}

export async function localAction(c: Ctx): Promise<Result> {
  if (!get(c, "local")) return null;
  if (!rateLimit("circle-local:" + c.id + ":" + c.me.id, 240, 3600000)) throw new HttpErr(429, "Too many tries. Wait a little and try again.");
  const lang = c.me.lang || "en";
  const members = await Promise.all(c.g.order.map(async (mid) => {
    const m = c.g.members[mid], travel = (await connectedCard(c.g, m, c.me))?.travel;
    return { id: mid, ...(await nearPlace(travel?.location || m.location, lang, c.origin)) };
  }));
  return Response.json({ lang, pending: members.some((m) => m.pending), members }, { headers: { "cache-control": "no-store" } });
}
