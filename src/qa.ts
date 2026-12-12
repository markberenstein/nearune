// Daily self-check. Runs shortly after boot and again each time the app's
// day rolls over (see todayKeyPT()), and logs a one-line "[qa] ..." summary
// plus one "[qa] FAIL ..." line per problem. Checks: color contrast (page
// tokens + every weather sky), clocks (every room's people have a valid
// timezone, backfilling when possible) and continuity (rooms load, the day
// key is sane, the legacy-room alias resolves).
import { allSkiesForQa, skyTextColors, underScrim, contrastRatio } from "./weather";
import { buildHomePage } from "./home-page";
import { listRoomIds, loadState, saveState, canonRoom } from "./storage";
import { resolveTimezoneFromLocation } from "./geo";
import { todayKeyPT, todayKeyFor } from "./util";
import { buildPageHtml } from "./page";

type Item = { label: string; ok: boolean; note: string };
type Report = { at: string; day: string; ok: boolean; checked: { contrast: number; rooms: number; people: number }; failures: string[]; fixed: string[]; checks: { name: string; ok: boolean; detail: string; items?: Item[] }[] };
let last: Report | null = null;
export function lastQaReport(): Report | null { return last; }

function lum(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ratio(a: string, b: string): number {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
const HEX = /^#[0-9a-fA-F]{6}$/;

function tokenBlocks(html: string): { light: Record<string, string>; dark: Record<string, string> } {
  const grab = (block: string) => {
    const out: Record<string, string> = {};
    for (const m of block.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\b/g)) out[m[1]] = m[2];
    return out;
  };
  const root = /:root\s*\{([^}]*)\}/.exec(html);
  const dark = /prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{([^}]*)\}/.exec(html);
  return { light: grab(root ? root[1] : ""), dark: grab(dark ? dark[1] : "") };
}

export async function runQa(): Promise<Report> {
  const failures: string[] = [];
  const fixed: string[] = [];
  let contrast = 0;
  const tokenItems: Item[] = [], skyItems: Item[] = [], clockItems: Item[] = [], roomItems: Item[] = [], contItems: Item[] = [];
  const need = (label: string, fg: string | undefined, bg: string | undefined, min: number) => {
    if (!fg || !bg || !HEX.test(fg) || !HEX.test(bg)) { failures.push(`contrast ${label}: missing color`); tokenItems.push({ label, ok: false, note: "missing color" }); return; }
    contrast++;
    const r = ratio(fg, bg);
    tokenItems.push({ label, ok: r >= min, note: r.toFixed(1) + ":1 (needs " + min + ":1)" });
    if (r < min) failures.push(`contrast ${label}: ${r.toFixed(1)}:1 (needs ${min}:1)`);
  };

  // 1) Page color tokens, light and dark.
  try {
    const { light, dark } = tokenBlocks(buildPageHtml("", "qa"));
    for (const [name, t] of [["light", light], ["dark", dark]] as const) {
      need(`${name} ink/bg`, t["ink"], t["bg"], 7);
      need(`${name} ink/surface`, t["ink"], t["surface"], 7);
      need(`${name} ink-soft/bg`, t["ink-soft"], t["bg"], 4.5);
      need(`${name} ink-soft/surface`, t["ink-soft"], t["surface"], 4.5);
      need(`${name} accent/surface`, t["accent"], t["surface"], 4.5);
      need(`${name} accent/bg`, t["accent"], t["bg"], 4.5);
      need(`${name} on-accent/accent`, t["on-accent"], t["accent"], 4.5);
    }
  } catch (e: any) { failures.push("contrast tokens: could not read page (" + (e?.message || e) + ")"); }

  // 1b) Text that sits directly on the weather sky (not inside a card) must use the sky ink,
  // otherwise it can be dark-on-dark at night (this is how the past-days journal went unreadable).
  try {
    const html = buildPageHtml("", "qa");
    for (const cls of ["journal-toggle", "journal-date", "journal-q", "journal-a", "journal-empty"]) {
      contrast++;
      const rule = new RegExp("body\\.weather-active[^{}]*\\." + cls + "\\b[^{}]*\\{[^}]*--weather-ink");
      const ok = rule.test(html);
      tokenItems.push({ label: "on-sky text ." + cls, ok, note: ok ? "uses sky ink" : "does not use sky ink" });
      if (!ok) failures.push("contrast on-sky text ." + cls + ": not using the sky ink (unreadable at night)");
    }
  } catch (e: any) { failures.push("contrast on-sky text: " + (e?.message || e)); }

  // 1c) A light box drawn inline (cream/light background) must set its own dark
  // text color; otherwise in dark mode it inherits near-white text (Dec 8: the
  // "They haven't joined yet" message preview was white on cream).
  try {
    const html = buildPageHtml("", "qa");
    const re = /style: "([^"]*background:(?:var\(--cream[^;"]*|#F[0-9A-Fa-f]{5}|#fff\b|#FFF\b|#ffffff|#FFFFFF)[^"]*)"/g;
    let m: RegExpExecArray | null, n = 0;
    while ((m = re.exec(html))) {
      contrast++; n++;
      if (!/(^|;)\s*color:/.test(m[1])) {
        const snip = m[1].slice(0, 70);
        tokenItems.push({ label: "light inline box", ok: false, note: "no text color: " + snip });
        failures.push("contrast light inline box without its own text color (white on cream in dark mode): " + snip);
      }
    }
    tokenItems.push({ label: "light inline boxes", ok: true, note: n + " checked" });
    // A button on the accent color must use --on-accent for its text: in the
    // live-sky look the accent is white, so white text vanishes (Dec 8: the
    // "Open Instagram" button was blank).
    const accentWhite = html.match(/[^{}]*\{[^}]*background:\s*var\(--accent\)[^}]*color:\s*#fff(?:fff)?\b[^}]*\}/gi) || [];
    contrast++;
    for (const rule of accentWhite) {
      const sel = rule.split("{")[0].trim().slice(0, 70);
      tokenItems.push({ label: "accent button text", ok: false, note: sel });
      failures.push("contrast " + sel + ": white text on the accent color (blank in the live-sky look); use var(--on-accent)");
    }
  } catch (e: any) { failures.push("contrast light inline boxes: " + (e?.message || e)); }

  // 1d) Hardcoded colors in inline styles: any inline style that sets both a
  // background and a text color as hex must reach 4.5:1 (Dec 11: WhatsApp button
  // was white on #25D366, about 2:1), and cream form fields need a dark placeholder
  // (iOS shows its pale default otherwise).
  try {
    const html2 = buildPageHtml("", "qa");
    const norm = (h: string) => (h.length === 4 ? "#" + h[1] + h[1] + h[2] + h[2] + h[3] + h[3] : h);
    const seen = new Set<string>();
    for (const m of html2.matchAll(/"([^"\n]*background:\s*(#[0-9a-fA-F]{3,6})\b[^"\n]*)"/g)) {
      const fgm = m[1].match(/(?:^|[;\s])color:\s*(#[0-9a-fA-F]{3,6})\b/);
      if (!fgm) continue;
      const bg = norm(m[2]), fg = norm(fgm[1]);
      if (!HEX.test(bg) || !HEX.test(fg)) continue;
      const key = fg + "/" + bg;
      if (seen.has(key)) continue;
      seen.add(key);
      contrast++;
      const r = ratio(fg, bg);
      if (r < 4.5) {
        tokenItems.push({ label: "inline colors " + key, ok: false, note: r.toFixed(1) + ":1" });
        failures.push("contrast inline " + fg + " on " + bg + ": " + r.toFixed(1) + ":1 (needs 4.5:1)");
      }
    }
    tokenItems.push({ label: "inline hardcoded colors", ok: true, note: seen.size + " pairs checked" });
    // The city note on the sign-up form ("Several places have that name"), set from
    // script (Dec 12: #f0605a was 3.2:1 on the cream form).
    for (const [fg, bg, where] of [["#B3361F", "#FBF3EC", "light"], ["#FFB4A8", "#14171F", "dark"], ["#FFB4A8", "#0B1230", "sky"]]) {
      contrast++;
      const r = ratio(fg, bg);
      if (r < 4.5) failures.push("contrast city note (" + where + ") " + fg + " on " + bg + ": " + r.toFixed(1) + ":1 (needs 4.5:1)");
    }
    const ph = html2.match(/\.cream-field::placeholder[^{]*\{[^}]*color:\s*(#[0-9a-fA-F]{6})/);
    contrast++;
    if (!ph) failures.push("contrast cream field placeholder: no .cream-field::placeholder color");
    else if (ratio(ph[1], "#F6E6D6") < 4.5) failures.push("contrast cream field placeholder " + ph[1] + ": " + ratio(ph[1], "#F6E6D6").toFixed(1) + ":1 (needs 4.5:1)");
  } catch (e: any) { failures.push("contrast inline colors: " + (e?.message || e)); }

  // 1e) Popups must scroll (Dec 11: the invite card grew taller than a phone
  // screen and its top and bottom could not be reached).
  try {
    const html3 = buildPageHtml("", "qa");
    const po = html3.match(/\.picker-overlay\s*\{[^}]*\}/);
    if (!po || !/overflow-y:\s*auto/.test(po[0]) || /align-items:\s*center;\s*justify-content:\s*center/.test(po[0])) failures.push("layout .picker-overlay: popups must scroll (overflow-y:auto, no dead-center flex); a tall card gets cut off on phones");
  } catch (e: any) { failures.push("layout popups: " + (e?.message || e)); }

  const tokenChecks = contrast;
  // 2) Every sky the app can show (day, night, dawn, dusk for each weather).
  // The live-sky look always uses WHITE text, written straight onto the sky
  // on the home tiles and in the room (countdown, past days, links), so the
  // check is white (and the softer near-white #E8ECF8) on every color of
  // the sky, after the sky's navy scrim. (The old check let dark text count,
  // but the redesign never uses dark text on the sky, so light skies passed
  // QA while white text on them was unreadable.)
  try {
    for (const s of allSkiesForQa()) {
      const a = s.theme.scrim || 0;
      const bgs = skyTextColors(s.theme, s.twilight).map((c) => underScrim(c, a));
      const white = Math.min(...bgs.map((b) => contrastRatio("#FFFFFF", b)));
      const soft = Math.min(...bgs.map((b) => contrastRatio("#E8ECF8", b)));
      const ok = white >= 4.5 && soft >= 4.5;
      contrast++;
      skyItems.push({ label: s.label, ok, note: "white " + white.toFixed(1) + ":1, soft text " + soft.toFixed(1) + ":1 (needs 4.5:1)" + (a ? ", wash " + Math.round(a * 100) + "%" : "") });
      if (!ok) failures.push(`contrast sky ${s.label}: white ${white.toFixed(1)}:1, soft ${soft.toFixed(1)}:1 (needs 4.5:1)`);
    }
  } catch (e: any) { failures.push("contrast skies: " + (e?.message || e)); }
  // 2b) Both pages actually lay the wash over the sky, and the home footer
  // isn't faded on the sky.
  try {
    const room = buildPageHtml("", "qa");
    const home = buildHomePage();
    const checksHome: [string, boolean][] = [
      ["room sky applies the wash", /w\.theme\.scrim/.test(room)],
      ["home tiles apply the wash", /w\.theme\.scrim/.test(home)],
      ["home footer full strength on the sky", /body\.home-sky-active \.foot \{ ?opacity: ?1/.test(home)],
    ];
    for (const [label, ok] of checksHome) {
      contrast++;
      skyItems.push({ label, ok, note: ok ? "yes" : "missing" });
      if (!ok) failures.push("contrast skies: " + label + " missing");
    }
  } catch (e: any) { failures.push("contrast skies: " + (e?.message || e)); }

  // 3) Clocks + 4) continuity across every room.
  let rooms = 0, people = 0;
  try {
    const ids = await listRoomIds();
    for (const id of ids) {
      rooms++;
      let st;
      try { st = await loadState(id); roomItems.push({ label: "Room " + rooms, ok: true, note: "loaded" }); } catch (e: any) { failures.push(`room ${id || "(legacy)"}: state unreadable`); roomItems.push({ label: "Room " + rooms, ok: false, note: "state unreadable" }); continue; }
      for (const k of ["mark", "nikita"] as const) {
        const p = st.people?.[k];
        if (!p) continue;
        people++;
        let valid = false;
        if (p.tz) { try { new Intl.DateTimeFormat("en-US", { timeZone: p.tz }); valid = true; } catch {} }
        const who = "Room " + rooms + ", partner " + (k === "mark" ? 1 : 2);
        if (valid) { clockItems.push({ label: who, ok: true, note: p.tz }); continue; }
        if (!p.location) { if (id !== "") { failures.push(`clock ${id}/${k}: no timezone and no location`); clockItems.push({ label: who, ok: false, note: "no timezone and no location" }); } continue; }
        const tz = await resolveTimezoneFromLocation(p.location).catch(() => null);
        if (tz) {
          await saveState(id, (s) => { if (s.people?.[k]) s.people[k]!.tz = tz; });
          fixed.push(`clock ${id}/${k}: set timezone ${tz}`);
          clockItems.push({ label: who, ok: true, note: "fixed automatically: " + tz });
        } else { failures.push(`clock ${id}/${k}: timezone missing and could not be resolved from "${p.location}"`); clockItems.push({ label: who, ok: false, note: "timezone missing, could not resolve" }); }
      }
    }
    const aliasOk = canonRoom("q7mvx3ke") === "";
    if (!aliasOk) failures.push("continuity: legacy alias q7mvx3ke no longer maps to the original room");
    contItems.push({ label: "Original-room link resolves", ok: aliasOk, note: aliasOk ? "resolves" : "broken" });
    const keyOk = /^\d{4}-\d{2}-\d{2}$/.test(todayKeyPT());
    if (!keyOk) failures.push("continuity: day key malformed");
    contItems.push({ label: "Day key is a valid date", ok: keyOk, note: todayKeyPT() });
  } catch (e: any) { failures.push("rooms: " + (e?.message || e)); }

  const has = (...p: string[]) => failures.filter((f) => p.some((x) => f.startsWith(x)));
  const grp = (name: string, bad: string[], okText: string, items: Item[]): { name: string; ok: boolean; detail: string; items: Item[] } =>
    ({ name, ok: bad.length === 0, detail: bad.length ? bad.join("; ") : okText, items });
  const checks = [
    grp("Page colors readable (light and dark)", has("contrast light", "contrast dark", "contrast tokens", "contrast on-sky"), tokenChecks + " color pairs pass", tokenItems),
    grp("Weather skies readable (day and night)", has("contrast sky", "contrast skies"), (contrast - tokenChecks) + " skies pass", skyItems),
    grp("Clocks have a valid timezone", has("clock"), people + " people across " + rooms + " rooms" + (fixed.length ? "; fixed " + fixed.length + " automatically" : ""), clockItems),
    grp("Every room loads", has("room ", "rooms"), rooms + " rooms loaded", roomItems),
    grp("Day key and original-room link", has("continuity"), "day key valid, legacy link resolves", contItems),
  ];
  last = { at: new Date().toISOString(), day: todayKeyPT(), ok: failures.length === 0, checked: { contrast, rooms, people }, failures, fixed, checks };
  console.log(`[qa] ${last.ok ? "PASS" : "FAIL"} day=${last.day} contrast=${contrast} rooms=${rooms} people=${people} fixed=${fixed.length} failures=${failures.length}`);
  for (const f of failures) console.log("[qa] FAIL " + f);
  for (const f of fixed) console.log("[qa] FIXED " + f);
  return last;
}

// Run once shortly after boot, then whenever the day key changes.
export function startQaSchedule(): void {
  let lastDay = "";
  const tick = async () => {
    const d = todayKeyPT();
    if (d === lastDay) return;
    lastDay = d;
    try { await runQa(); } catch (e: any) { console.log("[qa] FAIL runner crashed: " + (e?.message || e)); }
  };
  setTimeout(tick, 45_000);
  setInterval(tick, 60_000);
}

// Per-room check, run the first time each room is opened on a given day (see
// the /api/state handler): both people have a valid timezone, and the room's
// state loaded. Logs one short line per room per day.
const roomChecked = new Map<string, string>();
export function roomQaOnce(roomId: string, st: any): void {
  const day = todayKeyFor(st);
  if (roomChecked.get(roomId) === day) return;
  roomChecked.set(roomId, day);
  const problems: string[] = [];
  for (const k of ["mark", "nikita"] as const) {
    const p = st?.people?.[k];
    if (!p) continue;
    if (!p.tz) { problems.push(`${k} timezone missing`); continue; }
    try { new Intl.DateTimeFormat("en-US", { timeZone: p.tz }); } catch { problems.push(`${k} timezone invalid`); }
  }
  console.log(`[qa] room ${roomId || "(legacy)"} day=${day} ${problems.length ? "FAIL " + problems.join("; ") : "ok"}`);
}
