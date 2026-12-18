// Nearune admin — Analytics tab. Observability of new users and of everyone
// using the app: activity, time spent, the new-user journey, invites,
// notifications, feature use, traffic sources and the room funnel.
// Server-rendered; the only script is the chart tooltip and local-time fix.

import { ADMIN_HEAD, ADMIN_THEME_CSS, ADMIN_PTR, adminTabs } from "./admin-theme";
import type { FunnelReport } from "./funnel";
import { adminEsc as esc, funnelHtml, type AdminGroup, type AdminRoomSummary } from "./admin-page";

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) + "%" : "—");

function tile(label: string, value: string, sub: string): string {
  return `<div class="tile"><div class="tl">${esc(label)}</div><div class="tv">${value}</div><div class="ts">${sub}</div></div>`;
}

// Stacked bars per day: returning (bottom) + new (top). 2px gaps, rounded
// data-ends, hover tooltip. Server-built SVG, no library.
function activityChart(rep: FunnelReport): string {
  const days = rep.daily;
  if (!days.length) return "";
  const W = 760, H = 220, padL = 34, padR = 8, padT = 10, padB = 26;
  const max = Math.max(1, ...days.map((d) => d.newUsers + d.returning));
  const nice = max <= 4 ? 4 : max <= 10 ? 10 : Math.ceil(max / 5) * 5;
  const iw = W - padL - padR, ih = H - padT - padB;
  const bw = iw / days.length;
  const barW = Math.max(3, Math.min(28, bw - 6));
  const y = (v: number) => padT + ih - (v / nice) * ih;
  const grid = [0, nice / 2, nice]
    .map((g) => `<line x1="${padL}" x2="${W - padR}" y1="${y(g)}" y2="${y(g)}" class="grid"/><text x="${padL - 6}" y="${y(g) + 4}" class="ax" text-anchor="end">${g}</text>`)
    .join("");
  const label = (iso: string) => { const d = new Date(iso + "T12:00:00Z"); return (d.getUTCMonth() + 1) + "/" + d.getUTCDate(); };
  const step = Math.ceil(days.length / 7);
  const bars = days
    .map((d, i) => {
      const x = padL + i * bw + (bw - barW) / 2;
      const r = 4;
      let out = "";
      const retTop = y(d.returning), base = y(0);
      if (d.returning > 0) {
        const h = Math.max(2, base - retTop - (d.newUsers > 0 ? 1 : 0));
        out += `<rect x="${x}" y="${base - h}" width="${barW}" height="${h}" rx="${d.newUsers > 0 ? 0 : Math.min(r, h / 2)}" class="b-ret"/>`;
      }
      if (d.newUsers > 0) {
        const top = y(d.newUsers + d.returning);
        const bottom = d.returning > 0 ? retTop - 1 : base;
        const h = Math.max(2, bottom - top);
        out += `<rect x="${x}" y="${bottom - h}" width="${barW}" height="${h}" rx="${Math.min(r, h / 2)}" class="b-new"/>`;
      }
      const tip = `${label(d.day)}: ${d.newUsers + d.returning} people (${d.newUsers} new, ${d.returning} returning) · ${d.app} app, ${d.web} web · ${d.minutes} min on screen`;
      out += `<rect x="${padL + i * bw}" y="${padT}" width="${bw}" height="${ih}" class="hit" data-tip="${esc(tip)}"/>`;
      if (i % step === 0 || i === days.length - 1) out += `<text x="${x + barW / 2}" y="${H - 8}" class="ax" text-anchor="middle">${label(d.day)}</text>`;
      return out;
    })
    .join("");
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="People using Nearune each day">${grid}<line x1="${padL}" x2="${W - padR}" y1="${y(0)}" y2="${y(0)}" class="base"/>${bars}</svg>`;
}

// Sign-up activity per hour: new sign-ups (the funnel's "signed_up" moment,
// read from each room's saved sign-up times) in each of the last 24 hours,
// Pacific time, newest hour = the current, unfinished one. Test rooms (anyone
// named Test or Reviewer) are left out, like the rest of the admin.
const HOUR_MS = 3600000;
const isTestRoom = (r: AdminRoomSummary) => r.people.some((p) => /^(test|reviewer)\b/i.test(String(p.name || "").trim()));
function pacificHour(ms: number): string {
  return new Date(ms).toLocaleString("en-US", { timeZone: "America/Los_Angeles", hour: "numeric" });
}
function pacificDayHour(ms: number): string {
  return new Date(ms).toLocaleString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric", hour: "numeric" });
}
export function signupHours(rooms: AdminRoomSummary[], now = Date.now()): { start: number; count: number }[] {
  // Pacific offsets are whole hours, so UTC hour boundaries are Pacific ones.
  const first = Math.floor(now / HOUR_MS) * HOUR_MS - 23 * HOUR_MS;
  const hours = Array.from({ length: 24 }, (_, i) => ({ start: first + i * HOUR_MS, count: 0 }));
  for (const r of rooms) {
    if (isTestRoom(r)) continue;
    for (const iso of r.signups || []) {
      const t = Date.parse(iso);
      if (!isFinite(t) || t < first || t > now) continue;
      hours[Math.floor((t - first) / HOUR_MS)]!.count++;
    }
  }
  return hours;
}
function signupHoursHtml(rooms: AdminRoomSummary[]): string {
  const now = Date.now();
  const hours = signupHours(rooms, now);
  const total = hours.reduce((a, h) => a + h.count, 0);
  const W = 560, H = 230, padL = 30, padR = 8, padT = 10, padB = 26;
  const max = Math.max(1, ...hours.map((h) => h.count));
  const nice = max <= 4 ? 4 : max <= 10 ? 10 : Math.ceil(max / 5) * 5;
  const iw = W - padL - padR, ih = H - padT - padB;
  const bw = iw / hours.length;
  const barW = Math.max(3, Math.min(22, bw - 6));
  const y = (v: number) => padT + ih - (v / nice) * ih;
  const grid = [0, nice / 2, nice]
    .map((g) => `<line x1="${padL}" x2="${W - padR}" y1="${y(g)}" y2="${y(g)}" class="grid"/><text x="${padL - 6}" y="${y(g) + 4}" class="ax" text-anchor="end">${g}</text>`)
    .join("");
  const span = (h: { start: number }, i: number) => i === hours.length - 1 ? pacificDayHour(h.start) + " to now" : pacificDayHour(h.start) + " hour";
  const bars = hours
    .map((h, i) => {
      const x = padL + i * bw + (bw - barW) / 2;
      let out = "";
      if (h.count > 0) {
        const hgt = Math.max(2, y(0) - y(h.count));
        out += `<rect x="${x}" y="${y(0) - hgt}" width="${barW}" height="${hgt}" rx="${Math.min(4, hgt / 2)}" class="b-ret"/>`;
      }
      out += `<rect x="${padL + i * bw}" y="${padT}" width="${bw}" height="${ih}" class="hit" data-tip="${esc(span(h, i) + " PT: " + h.count + " sign-up" + (h.count === 1 ? "" : "s"))}"/>`;
      if (i % 3 === 0 || i === hours.length - 1) out += `<text x="${x + barW / 2}" y="${H - 8}" class="ax" text-anchor="middle">${i === hours.length - 1 ? "now" : esc(pacificHour(h.start))}</text>`;
      return out;
    })
    .join("");
  const chart = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="New sign-ups in each of the last 24 hours, Pacific time">${grid}<line x1="${padL}" x2="${W - padR}" y1="${y(0)}" y2="${y(0)}" class="base"/>${bars}</svg>`;
  // Table: newest hour first, as two 12-hour tables (side by side on a
  // computer, one under the other on a phone).
  const newest = hours.slice().reverse();
  const row = (h: { start: number; count: number }, i: number) =>
    `<tr><td>${i === 0 ? "Now (" + esc(pacificHour(h.start)) + ")" : esc(pacificDayHour(h.start))}</td><td class="${h.count ? "yes" : "no"}">${h.count || "—"}</td></tr>`;
  const table = (part: { start: number; count: number }[], off: number) =>
    `<table class="hrtbl"><thead><tr><th>Hour (PT)</th><th>Sign-ups</th></tr></thead><tbody>${part.map((h, i) => row(h, i + off)).join("")}</tbody></table>`;
  return `<div class="hrtotal"><b>${total}</b><span>new sign-up${total === 1 ? "" : "s"} in the last 24 hours &middot; ${esc(pacificDayHour(hours[0]!.start))} PT to now</span></div>
    <div class="grid2 hrgrid">
      <div>${chart}</div>
      <div class="hrtbls">${table(newest.slice(0, 12), 0)}${table(newest.slice(12), 12)}</div>
    </div>`;
}

const EVERYONE_GROUPS = new Set(["Using Nearune", "Features"]);
function stepsTable(rep: FunnelReport, everyone = false): string {
  let lastGroup = "";
  return rep.steps
    .filter((st) => EVERYONE_GROUPS.has(st.group) === everyone)
    .map((st) => {
      const base = everyone ? rep.activeAll : rep.newUsers;
      const n = everyone ? st.all : st.count;
      const head = st.group !== lastGroup ? `<div class="sg">${esc(st.group)}</div>` : "";
      lastGroup = st.group;
      const w = base ? Math.max(n ? 2 : 0, Math.round((n / base) * 100)) : 0;
      return head + `<div class="srow"><span class="sl">${esc(st.label)}</span><span class="bar"><i style="width:${w}%"></i></span><span class="sn">${n}</span><span class="sp">${pct(n, base)}</span></div>`;
    })
    .join("");
}

function featuresHtml(rooms: AdminRoomSummary[], rep: FunnelReport | null): string {
  const live = rooms.filter((r) => !r.closed && r.people.length > 0);
  const f = (r: AdminRoomSummary) => r.features || { voice: 0, puzzlePhotos: 0, puzzleSolved: 0, nhieRounds: 0, photos: 0 };
  const use = (r: AdminRoomSummary) => (rep && rep.roomUse && rep.roomUse[r.roomId]) || {};
  const per = rep ? rep.days + "d" : "";
  const n = live.length;
  const active = (r: AdminRoomSummary, k: string) => ((use(r) as any)[k] || 0) > 0;
  const voiceRooms = live.filter((r) => active(r, "voice_played") || active(r, "voice_recorded")).length;
  const puzzleRooms = live.filter((r) => active(r, "puzzle_uploaded")).length;
  const nhieRooms = live.filter((r) => active(r, "nhie_vote")).length;
  const ansRooms = live.filter((r) => active(r, "answer")).length;
  const tiles = [
    tile("Answering", `${ansRooms}<small> of ${n}</small>`, `rooms that answered a question in the last ${per}`),
    tile("Voice", `${voiceRooms}<small> of ${n}</small>`, `rooms that played or recorded a voice in the last ${per}`),
    tile("Puzzle", `${puzzleRooms}<small> of ${n}</small>`, `rooms that uploaded a puzzle photo in the last ${per}`),
    tile("Never Have I Ever", `${nhieRooms}<small> of ${n}</small>`, `rooms that played in the last ${per}`),
  ].join("");
  const num = (v: number | undefined) => (v ? `<span class="yes">${v}</span>` : `<span class="no">—</span>`);
  const rows = live
    .sort((a, b) => (a.roomId ? 1 : 0) - (b.roomId ? 1 : 0) || (b.daysAnswered || 0) - (a.daysAnswered || 0))
    .map((r) => {
      const x = f(r);
      const u: any = use(r);
      const name = !r.roomId ? "Original room" : r.roomName ? esc(r.roomName) : esc(r.roomId);
      return `<tr><td>${name}${r.friend ? ' <span class="muted">friend</span>' : ""}</td>
        <td>${num(u.answer)}</td>
        <td>${num(u.voice_played)}</td>
        <td>${x.voice ? `<span class="yes">${x.voice} of ${r.people.length}</span>` : '<span class="no">—</span>'}</td>
        <td>${num(u.puzzle_uploaded)}<span class="muted"> · ${x.puzzlePhotos} all time${x.puzzleSolved ? ", " + x.puzzleSolved + " solved" : ""}</span></td>
        <td>${num(u.nhie_vote)}<span class="muted"> · ${x.nhieRounds} rounds all time</span></td>
        <td>${u.lastDay ? esc(u.lastDay.slice(5)) : '<span class="no">—</span>'}</td></tr>`;
    })
    .join("");
  return `<div class="tiles">${tiles}</div>
  <div class="tblwrap"><table><thead><tr><th>Room</th><th>Answers</th><th>Voice plays</th><th>Voices set up</th><th>Puzzle uploads</th><th>NHIE votes</th><th>Last used</th></tr></thead><tbody>${rows || '<tr><td colspan="7" class="muted">No rooms yet.</td></tr>'}</tbody></table></div>`;
}

// Store taps from invite links before the funnel counted them (Dec 10-13),
// taken from the server log's [invite-event] step=store_tap lines (Mark,
// Dec 13). Test rooms left out (merrycomet27). The Get Nearune button with no
// badge counts as the phone's store (App Store on iPhone and computers).
const LOGGED_STORE_TAPS: { at: string; store: "apple" | "google" }[] = [
  { at: "2026-12-10T08:29:10Z", store: "apple" }, // happypanda52, Windows (before computers skipped the store page)
  { at: "2026-12-10T08:40:49Z", store: "apple" }, // velvetwren23
  { at: "2026-12-10T13:11:11Z", store: "apple" }, // speedyacorn51
  { at: "2026-12-11T07:21:41Z", store: "apple" }, // gentlebadger52
  { at: "2026-12-11T07:25:02Z", store: "apple" }, // brightmaple19
  { at: "2026-12-11T15:02:11Z", store: "apple" }, // dandytulip51
  { at: "2026-12-11T15:05:33Z", store: "apple" }, // fuzzyplum26
  { at: "2026-12-11T15:08:03Z", store: "apple" }, // luckydaisy43
  { at: "2026-12-12T19:00:57Z", store: "google" }, // peachymaple53
  { at: "2026-12-12T20:30:40Z", store: "apple" }, // fuzzyharbor50
];

// Vicini rooms created (groups, src/circle.ts) in the last `days` days, by type,
// plus people who joined one by invite link. Invites sent or opened are not
// tracked for groups yet, so only creations and joins are shown.
function viciniHtml(groups: AdminGroup[], days: number): string {
  const since = Date.now() - days * 86400000;
  const made = groups.filter((g) => Date.parse(g.createdAt) >= since);
  const big = groups.filter((g) => g.count > 3);
  const heads = (gs: AdminGroup[]) => gs.reduce((a, g) => a + g.count, 0);
  const joins = groups.reduce((a, g) => a + g.joined.filter((t) => Date.parse(t) >= since).length, 0);
  const tiles = [
    tile("Vicini rooms created", String(made.length), `last ${days} days &middot; ${groups.length} in all`),
    tile("People in those rooms", String(heads(made)), `in the ${made.length} room${made.length === 1 ? "" : "s"} created in the last ${days} days`),
    tile("5. More than 3 people", String(big.length), `Vicini rooms with 4 to 6 people now &middot; ${big.filter((g) => Date.parse(g.createdAt) >= since).length} of them started in the last ${days} days`),
    tile("Joined by invite", String(joins), `people who joined a group from its link, last ${days} days`),
  ].join("");
  // One click on a type opens its rooms (plain <details>, no script).
  const kinds: [string, string, string][] = [["4a", "Thruple", "thruple"], ["4b", "Family", "family"], ["4c", "Friends", "friends"]];
  const blocks = kinds
    .map(([no, label, key]) => {
      const mine = made.filter((g) => g.key === key);
      const rows = mine
        .map((g) => `<tr><td>${esc(g.name) || "Unnamed"}<br><span class="muted small">${esc(g.id)}</span></td><td>${g.count} of ${g.max}</td><td>${esc(g.createdAt.slice(0, 10))}</td><td class="muted small">${g.people.map(esc).join("<br>")}</td></tr>`)
        .join("");
      const body = mine.length
        ? `<div class="tblwrap"><table><thead><tr><th>Room</th><th>People</th><th>Started</th><th>Who</th></tr></thead><tbody>${rows}</tbody></table></div>`
        : `<p class="muted small" style="margin:10px 0 0">None created in the last ${days} days.</p>`;
      return `<details class="vk"><summary><span class="tl">${no}. ${esc(label)}</span><b class="tv">${mine.length}</b><span class="ts">${heads(mine)} people &middot; tap to see the rooms</span></summary>${body}</details>`;
    })
    .join("");
  return `<style>
    .vks { display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:12px; align-items:start; margin-bottom:16px; }
    details.vk { background:var(--surface); border:1px solid var(--line); border-radius:14px; padding:14px 16px; }
    details.vk[open] { grid-column:1 / -1; }
    details.vk summary { cursor:pointer; list-style:none; display:flex; flex-direction:column; }
    details.vk summary::-webkit-details-marker { display:none; }
  </style>
  <div class="tiles">${tiles}</div>
  <div class="vks">${blocks}</div>
  <p class="note">Invites sent and opened are not tracked for Vicini groups yet; "Joined by invite" counts people added after the person who started the group.</p>`;
}

export function buildAnalyticsPage(rooms: AdminRoomSummary[], rep: FunnelReport | null, secret: string, groups: AdminGroup[] = []): string {
  const qs = "secret=" + encodeURIComponent(secret);
  const d = rep ? rep.days : 7;
  const toggle = [7, 30, 90]
    .map((n) => `<a class="${n === d ? "on" : ""}" href="/analytics?${qs}&fdays=${n}">${n}d</a>`)
    .join("");
  const logged = LOGGED_STORE_TAPS.filter((t) => Date.parse(t.at) >= Date.now() - d * 86400000);
  const fromLog: Record<string, number> = {
    invite_to_store: logged.length,
    invite_to_store_apple: logged.filter((t) => t.store === "apple").length,
    invite_to_store_google: logged.filter((t) => t.store === "google").length,
  };
  const c = (k: string) => (rep ? rep.steps.find((x) => x.key === k)?.count || 0 : 0) + (rep ? fromLog[k] || 0 : 0);
  const startedCount = rep
    ? Math.max(c("room_created") + c("friend_matched"), c("signed_up"))
    : 0;

  const kpis = rep
    ? [
        tile("Active this week", String(rep.activeWeek), `${rep.activeToday} today &middot; ${pct(rep.activeWeekApp, rep.activeWeek)} iPhone app`),
        tile("New users", String(rep.newUsers), `${rep.appUsers} app &middot; ${rep.webUsers} web &middot; last ${d} days`),
        tile("Got started", pct(startedCount, rep.newUsers), `${startedCount} created a room or got matched`),
        tile("Partner joined", pct(c("partner_joined"), rep.newUsers), `${c("partner_joined")} of ${rep.newUsers} new users`),
        tile("Time per day", `${rep.avgMinutesPerDay}<small> min</small>`, `average per person per active day &middot; ${rep.totalMinutes} min total`),
        tile("Notifications on", pct(c("notif_allowed"), c("notif_asked")), `${c("notif_allowed")} of ${c("notif_asked")} asked`),
      ].join("")
    : "";

  const r = rep ? rep.retention : { nextDay: 0, nextDayOf: 0, week: 0, weekOf: 0 };
  // Steps side by side; each shows its % of the step named in `of` (default:
  // the one before it).
  const flow = (items: [string, number, number?][]) =>
    `<div class="flow" style="grid-template-columns:repeat(${items.length}, minmax(0, 1fr))">${items
      .map(([l, v, of], i) => {
        const base = typeof of === "number" ? items[of][1] : i ? items[i - 1][1] : null;
        const ofLabel = typeof of === "number" ? " of " + items[of][0] : "";
        return `<div class="fs"><b>${v}</b><span>${esc(l)}</span>${base !== null ? `<em>${pct(v, base)}${esc(ofLabel)}</em>` : ""}</div>`;
      })
      .join("")}</div>`;

  const landing = rep && rep.landing.length
    ? rep.landing.map((x) => `<tr><td>/${esc(x.page)}</td><td>${esc(x.source)}</td><td>${x.views}</td><td>${x.taps}</td><td>${x.playTaps || 0}</td><td>${pct(x.taps + (x.playTaps || 0), x.views)}</td></tr>`).join("")
    : `<tr><td colspan="6" class="muted">No landing page visits yet in this period.</td></tr>`;

  const recent = rep && rep.recent.length
    ? rep.recent
        .map((u) => `<tr><td><span class="local-time" data-ts="${new Date(u.first).toISOString()}">${esc(new Date(u.first).toISOString().slice(0, 16).replace("T", " "))} UTC</span></td>
          <td>${u.plat === "app" ? "iPhone app" : "web"}</td><td>${esc(u.last)}</td><td>${u.daysOpen}</td><td>${u.minutes}</td>
          <td class="muted small">${esc(u.reached.join(" → "))}</td></tr>`)
        .join("")
    : `<tr><td colspan="6" class="muted">No new users yet in this period.</td></tr>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Nearune Analytics</title>
<link rel="manifest" href="/manifest.webmanifest?${qs}">
${ADMIN_HEAD}
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<style>
  :root { color-scheme: light; --bg:#FBF3EC; --surface:#FFFFFF; --ink:#2B211B; --ink-soft:#8B7A6C; --line:#E8D9C8; --accent:#C1673B; --c-ret:#C1673B; --c-new:#3E7CB1; --track:#F1E6DA; }
  @media (prefers-color-scheme: dark) {
    :root { color-scheme: dark; --bg:#14171F; --surface:#1D2130; --ink:#F2EFE9; --ink-soft:#A9AAB8; --line:#2B3040; --accent:#E8B75A; --c-ret:#C87534; --c-new:#4F8FD6; --track:#262B3A; }
  }
  * { box-sizing:border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif; }
  .wrap { max-width:1120px; margin:0 auto; padding:24px 16px 60px; }
  .head { display:flex; align-items:center; gap:12px; flex-wrap:wrap; margin-bottom:6px; }
  h1 { font-size:1.5rem; margin:0; }
  .tabs, .seg { display:flex; gap:4px; background:var(--surface); border:1px solid var(--line); border-radius:999px; padding:3px; }
  .tabs { margin-left:auto; }
  .tabs a, .seg a { padding:6px 14px; border-radius:999px; text-decoration:none; color:var(--ink-soft); font-weight:600; font-size:0.85rem; }
  .tabs a.on, .seg a.on { background:var(--accent); color:#fff; }
  .sub { color:var(--ink-soft); font-size:0.85rem; margin:4px 0 18px; }
  h2 { font-size:1.05rem; margin:0 0 12px; }
  .card { background:var(--surface); border:1px solid var(--line); border-radius:16px; padding:18px; margin-bottom:16px; }
  .card .hint { color:var(--ink-soft); font-size:0.8rem; margin:-6px 0 12px; }
  .tiles { display:grid; grid-template-columns:repeat(auto-fit, minmax(160px, 1fr)); gap:12px; margin-bottom:16px; }
  .tile { background:var(--surface); border:1px solid var(--line); border-radius:14px; padding:14px 16px; }
  .tl { color:var(--ink-soft); font-size:0.75rem; font-weight:600; text-transform:uppercase; letter-spacing:0.03em; }
  .tv { font-size:1.9rem; font-weight:800; margin:4px 0 2px; font-variant-numeric:tabular-nums; }
  .tv small { font-size:0.9rem; font-weight:600; color:var(--ink-soft); }
  .ts { color:var(--ink-soft); font-size:0.78rem; line-height:1.35; }
  .grid2 { display:grid; grid-template-columns:1.25fr 1fr; gap:16px; }
  @media (max-width: 820px) { .grid2 { grid-template-columns:1fr; } }
  .chart { width:100%; height:auto; display:block; }
  .chart .grid { stroke:var(--line); stroke-width:1; }
  .chart .base { stroke:var(--ink-soft); stroke-width:1; opacity:0.5; }
  .chart .ax { fill:var(--ink-soft); font-size:11px; }
  .chart .b-ret { fill:var(--c-ret); }
  .chart .b-new { fill:var(--c-new); }
  .chart .hit { fill:transparent; cursor:default; }
  .chart .hit:hover { fill:var(--ink); opacity:0.05; }
  .legend { display:flex; gap:16px; font-size:0.8rem; color:var(--ink-soft); margin:2px 0 8px; }
  .legend i { display:inline-block; width:10px; height:10px; border-radius:3px; margin-right:6px; vertical-align:-1px; }
  #tip { position:fixed; pointer-events:none; background:var(--ink); color:var(--bg); font-size:0.78rem; padding:6px 9px; border-radius:8px; display:none; max-width:280px; z-index:5; }
  .sg { font-size:0.7rem; font-weight:700; text-transform:uppercase; letter-spacing:0.05em; color:var(--ink-soft); margin:14px 0 6px; }
  .sg:first-child { margin-top:0; }
  .srow { display:grid; grid-template-columns:minmax(150px, 1.4fr) 1fr 36px 44px; align-items:center; gap:10px; padding:5px 0; font-size:0.86rem; }
  .bar { background:var(--track); border-radius:6px; height:8px; overflow:hidden; }
  .bar i { display:block; height:100%; background:var(--c-ret); border-radius:6px; }
  .sn, .sp { text-align:right; font-variant-numeric:tabular-nums; }
  .sp { color:var(--ink-soft); font-size:0.78rem; }
  .flow { display:grid; gap:8px; margin-bottom:6px; }
  .fs { background:var(--bg); border-radius:12px; padding:10px 12px; display:flex; flex-direction:column; min-width:0; }
  .fs b { font-size:1.3rem; }
  .fs span { color:var(--ink-soft); font-size:0.75rem; }
  .fs em { font-style:normal; font-size:0.72rem; color:var(--accent); font-weight:700; margin-top:2px; }
  .arr { align-self:center; color:var(--ink-soft); }
  .mini { color:var(--ink-soft); font-size:0.8rem; margin:10px 0 0; }
  .tblwrap { overflow-x:auto; }
  table { width:100%; border-collapse:collapse; font-size:0.85rem; }
  th, td { text-align:left; padding:8px 10px; border-bottom:1px solid var(--line); vertical-align:top; }
  th { color:var(--ink-soft); font-weight:600; font-size:0.72rem; text-transform:uppercase; letter-spacing:0.03em; }
  table.funnel td:nth-child(n+2), table.funnel th:nth-child(n+2) { text-align:right; }
  .muted { color:var(--ink-soft); }
  .small { font-size:0.75rem; }
  .yes { font-weight:600; }
  .no { color:var(--ink-soft); }
  .note { color:var(--ink-soft); font-size:0.78rem; margin-top:10px; }
  .hrtotal { display:flex; align-items:baseline; gap:10px; flex-wrap:wrap; margin:0 0 12px; }
  .hrtotal b { font-size:1.9rem; font-weight:800; font-variant-numeric:tabular-nums; }
  .hrtotal span { color:var(--ink-soft); font-size:0.85rem; }
  .hrgrid { align-items:start; grid-template-columns:1.4fr 1fr; }
  @media (max-width: 820px) { .hrgrid { grid-template-columns:1fr; } }
  .hrtbls { display:grid; grid-template-columns:1fr 1fr; gap:0 18px; }
  @media (max-width: 520px) { .hrtbls { grid-template-columns:1fr; } .hrgrid .chart .ax { font-size:17px; } }
  table.hrtbl td, table.hrtbl th { padding:4px 8px; white-space:nowrap; }
  table.hrtbl td:nth-child(2), table.hrtbl th:nth-child(2) { text-align:right; font-variant-numeric:tabular-nums; }
${ADMIN_THEME_CSS}
</style>
</head>
<body>
<div class="wrap">
  <div class="head">
    <h1>Analytics</h1>
    <nav class="seg">${toggle}</nav>
    ${adminTabs("analytics", qs)}
  </div>
  <p class="sub">New users and everyone using Nearune, last ${d} days. Anonymous: a random ID per phone or browser, no names or messages. Counting began Nov 8, 2026.</p>

  ${rep ? `<div class="tiles">${kpis}</div>` : `<div class="card muted">Analytics data isn't available yet.</div>`}

  ${rep ? `<div class="card">
    <h2>People using Nearune each day</h2>
    <div class="legend"><span><i style="background:var(--c-ret)"></i>Returning</span><span><i style="background:var(--c-new)"></i>New</span></div>
    ${activityChart(rep)}
    <p class="note">Hover a day for details, including minutes on screen. Shows up to the last 30 days.</p>
  </div>` : ""}

  <div class="card">
    <h2>Sign-up activity per hour</h2>
    <p class="hint">People who finished sign-up (started a room or joined from an invite), each hour of the last 24 hours in Pacific time. Test rooms (anyone named Test or Reviewer) are left out.</p>
    ${signupHoursHtml(rooms)}
  </div>

  <div class="card">
    <h2>Vicini rooms created</h2>
    <p class="hint">Group rooms from the Vicini app, by type. Not counted in the Nearune numbers above.</p>
    ${viciniHtml(groups, d)}
  </div>

  ${rep ? `<div class="grid2">
    <div class="card">
      <h2>New user journey</h2>
      <p class="hint">Share of the ${rep.newUsers} new users who reached each step.</p>
      ${stepsTable(rep)}
      <h2 style="margin-top:22px">Everyone using Nearune</h2>
      <p class="hint">All ${rep.activeAll} people active in the last ${rep.days} days, you and existing users included. Counted since Nov 8 evening.</p>
      ${stepsTable(rep, true)}
    </div>
    <div>
      <div class="card">
        <h2>Invites</h2>
        ${flow([["shared", c("invite_sent")], ["opened", c("invite_opened")], ["to a store", c("invite_to_store"), 1], ["joined", c("invite_joined"), 1]])}
        <p class="muted">To a store: App Store ${c("invite_to_store_apple")} · Google Play ${c("invite_to_store_google")}${logged.length ? ` (includes ${logged.length} from the server log, Dec 10&ndash;12)` : ""}</p>
      </div>
      <div class="card">
        <h2>Notifications</h2>
        ${flow([["asked", c("notif_asked")], ["turned on", c("notif_allowed")]])}
        <p class="mini">Not now: <b>${c("notif_declined")}</b> &middot; Blocked in settings: <b>${c("notif_blocked")}</b></p>
      </div>
      <div class="card">
        <h2>Came back</h2>
        <div class="flow" style="grid-template-columns:repeat(2, minmax(0, 1fr))">
          <div class="fs"><b>${pct(r.nextDay, r.nextDayOf)}</b><span>came back the next day</span><em>${r.nextDay} of ${r.nextDayOf} new users</em></div>
          <div class="fs"><b>${pct(r.week, r.weekOf)}</b><span>still opening after a week</span><em>${r.week} of ${r.weekOf} new users</em></div>
        </div>
      </div>
    </div>
  </div>` : ""}

  <div class="card">
    <h2>Features in use</h2>
    <p class="hint">Every room and every person, the Original room included. Counts are for the last ${rep ? rep.days : 7} days, counted since Nov 9; "all time" comes from each room's saved data.</p>
    ${featuresHtml(rooms, rep)}
  </div>

  <div class="card">
    <h2>Where new users come from</h2>
    <p class="hint">Landing page visits and App Store taps by source. Tag ad links like ?utm_campaign=military_test.</p>
    <div class="tblwrap"><table class="funnel"><thead><tr><th>Page</th><th>Source</th><th>Visits</th><th>App Store taps</th><th>Google Play taps</th><th>Tap rate</th></tr></thead><tbody>${landing}</tbody></table></div>
  </div>

  <div class="card">
    ${funnelHtml(rooms).replace("<h2>Room funnel</h2>", "<h2>Room funnel (all rooms, all time)</h2>")}
  </div>

  <div class="card">
    <h2>Recent new users</h2>
    <div class="tblwrap"><table><thead><tr><th>First seen</th><th>Where</th><th>Got as far as</th><th>Days</th><th>Minutes</th><th>Path</th></tr></thead><tbody>${recent}</tbody></table></div>
  </div>
</div>
<div id="tip"></div>
<script>
  (function () {
    var tip = document.getElementById("tip");
    document.addEventListener("mousemove", function (e) {
      var t = e.target && e.target.getAttribute && e.target.getAttribute("data-tip");
      if (!t) { tip.style.display = "none"; return; }
      tip.textContent = t; tip.style.display = "block";
      tip.style.left = Math.min(e.clientX + 12, window.innerWidth - 290) + "px"; tip.style.top = (e.clientY + 14) + "px";
    });
    document.addEventListener("touchstart", function (e) {
      var t = e.target && e.target.getAttribute && e.target.getAttribute("data-tip");
      if (!t) { tip.style.display = "none"; return; }
      var p = e.touches[0]; tip.textContent = t; tip.style.display = "block";
      tip.style.left = Math.min(p.clientX + 8, window.innerWidth - 290) + "px"; tip.style.top = (p.clientY - 50) + "px";
    }, { passive: true });
    var els = document.querySelectorAll(".local-time");
    for (var i = 0; i < els.length; i++) {
      var dt = new Date(els[i].getAttribute("data-ts"));
      if (!isNaN(dt.getTime())) els[i].textContent = dt.toLocaleString([], { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });
    }
  })();
</script>
${ADMIN_PTR}
</body>
</html>`;
}
