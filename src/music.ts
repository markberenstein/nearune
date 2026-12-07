// Nearune — top songs chart at a free-text location, via Apple's public
// "most played" marketing feed (no API key required — same no-auth
// approach as localnews.ts's Google News RSS and weather.ts's Open-Meteo
// calls) for the chart listing itself (title/artist/rank/artwork — just
// metadata, no account needed to read it), plus a 30-second preview clip
// for every song from Deezer's public search API instead of Apple's. Apple
// previews are plain files too, but Deezer's search needs no API key NOR
// any Apple ID/Apple Music association on the listener's end — one person
// on this app hit real trouble getting Apple's preview/trailer links to
// play without Apple Music configured on their phone, so previews now come
// from a source that works the same for everyone regardless of what
// they're signed into. One lookup per song, run in parallel (movies.ts
// gets previews for free from its own feed; this chart's metadata feed
// doesn't include them, so each song needs its own lookup so every entry
// in the expanded top-5 list — not just the collapsed #1 — gets a play
// button). Billboard doesn't publish city-level charts — its charts are
// national — so "near you" here really means "popular in your country" the
// same way weather.ts picks a temperature unit per country rather than per
// city. See resolveCountryCode in geo.ts for how a free-text location
// becomes a chart region.

import { resolveCountryCode, resolveTimezoneFromLocation } from "./geo";

export type SongEntry = {
  rank: number;
  title: string;
  artist: string;
  url: string;
  artworkUrl: string;
  previewUrl: string | null;
};
export type MusicChart = SongEntry[] | null;

const chartCache = new Map<string, { at: number; value: MusicChart }>();
const CHART_TTL = 6 * 60 * 60 * 1000; // 6 hours — a top-songs chart doesn't move fast
// A failed/empty fetch (Apple's feed is occasionally down or slow — seen a
// real 504 from apple's own servers for the US songs chart) gets a much
// shorter TTL, so a transient outage doesn't lock in "no chart" for a
// whole 6-hour window once Apple recovers.
const FAILURE_TTL = 2 * 60 * 1000; // 2 minutes

// Deezer's search API is public, keyless, and returns a direct, DRM-free
// 30s mp3 — no Apple ID, Apple Music subscription, or region-matched
// Apple account required to play it, unlike some of Apple's own
// preview/trailer links. A plain-text "title artist" query (no field
// quoting — that returned zero results in testing) works better than a
// structured query for matching Apple's chart titles against Deezer's
// catalog.
async function fetchPreviewUrl(title: string, artist: string): Promise<string | null> {
  if (!title) return null;
  try {
    const q = [title, artist].filter(Boolean).join(" ");
    const res = await fetch("https://api.deezer.com/search?q=" + encodeURIComponent(q) + "&limit=1");
    if (!res.ok) return null;
    const data: any = await res.json();
    const first = data && Array.isArray(data.data) && data.data[0];
    return (first && typeof first.preview === "string" && first.preview) || null;
  } catch {
    return null;
  }
}


// Fresh preview bytes for one song, served through our own /api/music-preview
// route. Deezer's mp3 links carry a short-lived signed token (they stop
// working within hours, but the chart is cached for 6), and their CDN can be
// refused for listeners in some countries, so the link is never handed to the
// browser: the server looks it up when someone taps play, downloads the clip,
// and serves it from our own domain. Falls back to Apple's iTunes preview.
const previewCache = new Map<string, { at: number; type: string; bytes: ArrayBuffer }>();
const PREVIEW_TTL = 60 * 60 * 1000;
async function grab(url: string): Promise<{ type: string; bytes: ArrayBuffer } | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) return null;
    const bytes = await res.arrayBuffer();
    if (bytes.byteLength < 10_000 || bytes.byteLength > 3_000_000) return null;
    return { type: res.headers.get("content-type") || "audio/mpeg", bytes };
  } catch { return null; }
}
// Apple chart entries carry the track's own id and store country in their
// link (".../hk/album/...?i=123"). Looking the track up by that id finds its
// preview even when the title is in another script or has "(feat. ...)" text.
export function trackRef(url: string): { id: string; cc: string } | null {
  const m = /music\.apple\.com\/([a-z]{2})\/.*[?&]i=(\d+)/i.exec(url || "");
  return m ? { cc: m[1].toLowerCase(), id: m[2] } : null;
}
export async function previewClip(title: string, artist: string, ref?: { id: string; cc: string } | null): Promise<{ type: string; bytes: ArrayBuffer } | null> {
  title = title.slice(0, 120); artist = artist.slice(0, 120);
  if (!title) return null;
  const key = (title + "|" + artist).toLowerCase();
  const hit = previewCache.get(key);
  if (hit && Date.now() - hit.at < PREVIEW_TTL) return hit;
  let got: { type: string; bytes: ArrayBuffer } | null = null;
  let via = "";
  const deezer = await fetchPreviewUrl(title, artist);
  if (deezer) { got = await grab(deezer); via = "deezer"; }
  if (!got && ref && /^\d+$/.test(ref.id) && /^[a-z]{2}$/.test(ref.cc)) {
    try {
      const res = await fetch("https://itunes.apple.com/lookup?id=" + ref.id + "&country=" + ref.cc, { signal: AbortSignal.timeout(8000) });
      const j: any = res.ok ? await res.json() : null;
      const u = j && j.results && j.results[0] && j.results[0].previewUrl;
      if (typeof u === "string") { got = await grab(u); via = "itunes-id"; }
    } catch {}
  }
  if (!got) {
    // Same search again with "(feat. ...)" and bracketed text removed.
    const clean = title.replace(/[(\[][^)\]]*[)\]]/g, " ").replace(/\s+/g, " ").trim();
    if (clean && clean !== title) {
      const d2 = await fetchPreviewUrl(clean, artist);
      if (d2) { got = await grab(d2); via = "deezer-clean"; }
    }
  }
  if (!got) {
    try {
      const q = [title, artist].filter(Boolean).join(" ");
      const res = await fetch("https://itunes.apple.com/search?media=music&entity=song&limit=1&term=" + encodeURIComponent(q), { signal: AbortSignal.timeout(8000) });
      const j: any = res.ok ? await res.json() : null;
      const u = j && j.results && j.results[0] && j.results[0].previewUrl;
      if (typeof u === "string") { got = await grab(u); via = "itunes"; }
    } catch {}
  }
  console.log("[music] preview " + (got ? "ok via " + via : "FAIL") + ": " + key);
  if (!got) return null;
  if (previewCache.size > 300) previewCache.clear();
  const entry = { at: Date.now(), ...got };
  previewCache.set(key, entry);
  return entry;
}

// Top `limit` songs (default 5) currently popular in whichever country a
// free-text location resolves to.
// Places with no Apple Music chart of their own (Apple answers HTTP 500 or
// nothing for them, e.g. Sudan) borrow a nearby country's chart, which the
// room still shows as "Popular near {name}" (Mark, Dec 6).
const CHART_FALLBACK: Record<string, string> = {
  sd: "eg", ss: "ke", so: "ke", et: "ke", er: "eg", dj: "eg", ly: "eg", sy: "lb", ye: "sa", ir: "ae", af: "pk", iq: "jo",
  cu: "mx", ve: "co", ht: "do", kp: "kr", mm: "th", ps: "jo", cd: "ng", cf: "cm", td: "ne", gn: "sn",
  ls: "za", sz: "za",
};
// Any other country with no chart (Mark, Dec 7: Lesotho) borrows a big
// chart from its part of the world, read off the place's time zone.
const REGION_CHART: Record<string, string> = { Africa: "za", Asia: "in", Europe: "gb", America: "us", Australia: "au", Pacific: "au", Atlantic: "gb", Indian: "in" };
export async function topSongs(location: string, limit = 5, fresh = false): Promise<MusicChart> {
  const country = await resolveCountryCode(location);
  if (!country) return null;
  let alt = CHART_FALLBACK[country];
  if (!alt) {
    const tz = await resolveTimezoneFromLocation(location).catch(() => null);
    const reg = tz ? REGION_CHART[tz.split("/")[0]] : undefined;
    if (reg && reg !== country) alt = reg;
  }
  // Once a listed country's own chart has failed, go straight to the
  // neighbor's for a day instead of waiting on Apple's retries every time.
  const skipOwnUntil = noOwnChart.get(country) || 0;
  if (alt && Date.now() < skipOwnUntil) return topSongsFor(alt, limit, fresh);
  const own = await topSongsFor(country, limit, fresh);
  if (own && own.length) return own;
  if (!alt) return own;
  noOwnChart.set(country, Date.now() + 24 * 60 * 60 * 1000);
  return topSongsFor(alt, limit, fresh);
}
const noOwnChart = new Map<string, number>();

async function topSongsFor(country: string, limit: number, fresh: boolean): Promise<MusicChart> {
  const cacheKey = country + "|" + limit;
  const cached = chartCache.get(cacheKey);
  if (cached && !fresh) {
    const ttl = cached.value ? CHART_TTL : FAILURE_TTL;
    if (Date.now() - cached.at < ttl) return cached.value;
  }
  let value: MusicChart = null;
  // Apple's feed often answers 504 for a few seconds at a time, so try up to
  // 3 times before giving up. Apple's feed only serves a few fixed sizes
  // (10/25/50/100) — always pull 10 and slice down to what was asked for.
  const url = "https://rss.applemarketingtools.com/api/v2/" + country + "/music/most-played/10/songs.json";
  for (let attempt = 1; attempt <= 3 && !value; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (res.ok) {
        const data: any = await res.json();
        const results: any[] = (data && data.feed && Array.isArray(data.feed.results) && data.feed.results) || [];
        const top = results.slice(0, limit);
        if (top.length) {
          value = top.map((r, i) => ({
            rank: i + 1,
            title: r.name || "",
            artist: r.artistName || "",
            url: r.url || "",
            artworkUrl: r.artworkUrl100 || "",
            previewUrl: r.name ? "/api/music-preview?t=" + encodeURIComponent(r.name || "") + "&a=" + encodeURIComponent(r.artistName || "") + (trackRef(r.url || "") ? "&i=" + trackRef(r.url || "")!.id + "&c=" + trackRef(r.url || "")!.cc : "") : null,
          }));
        } else {
          console.log("[music] fetch " + country + " -> HTTP 200 but no results");
          break; // an empty chart won't improve on retry
        }
      } else {
        console.log("[music] fetch " + country + " -> HTTP " + res.status + " (attempt " + attempt + ")");
        if (res.status < 500) break; // 4xx won't improve on retry
      }
    } catch (err: any) {
      console.log("[music] fetch " + country + " -> threw: " + (err && err.message ? err.message : String(err)) + " (attempt " + attempt + ")");
    }
    if (!value && attempt < 3) await new Promise((r) => setTimeout(r, 700 * attempt));
  }
  // If Apple is down right now but we had a good chart before, keep showing
  // it rather than blanking the Local Feel tab.
  if (!value && cached && cached.value) {
    chartCache.set(cacheKey, { at: Date.now() - CHART_TTL + FAILURE_TTL, value: cached.value });
    return cached.value;
  }
  chartCache.set(cacheKey, { at: Date.now(), value });
  return value;
}
