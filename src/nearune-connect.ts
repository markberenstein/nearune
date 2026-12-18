// Nearune Connect (Mark, Dec 17): Nearune is the launch pad for its sibling
// apps (Alba, Vicini, and what comes next). One place for all of them:
//
//  - APPS: each sibling app is an entry here, not new code.
//  - GET /j/connect?app=<id>&state=<s>: the one-tap link. A sibling app opens
//    this address; on a phone with Nearune, nearune.ai/j/* opens the Nearune
//    app (iPhone apple-app-site-association and Android's /j/ link filter, no
//    Nearune build needed). The page asks "Show your Nearune card in <app>?",
//    gets the person's code from their own room, and sends them back to
//    <app's scheme>://connect?code=<code>&state=<s>. The app redeems the code
//    exactly as if it had been typed, so the typed 6-letter code stays the
//    fallback for a different phone or the web.
//  - "Your Nearune apps" in each room's Settings (page.ts) reads the same list.
//
// The page only ever uses the person's own rooms on this device, and the code
// shares only what that app's own connect already shares (for Vicini:
// src/circle-connect.ts).
import { GOOGLE_PLAY_URL } from "./play-badge";

export type SiblingApp = {
  id: string;
  name: string;
  /** Where the app is sent back to after Allow, with ?code=&state= added. */
  returnUrl: string;
  /** What the app will show, in one line for the Allow screen. */
  shares: string;
  ios: string;
  android: string;
  /** Room API that hands out this person's code: POST <room>/api/<codePath> { who, action: "code" }. */
  codePath: string;
  live: () => boolean;
};

export const APPS: Record<string, SiblingApp> = {
  vicini: {
    id: "vicini",
    name: "Vicini",
    returnUrl: "vicini://connect",
    shares: "Your song for today and the city you're in show on your card in your Vicini group. Your photo only if you turn it on there. Nothing about the other person in this room.",
    ios: "https://apps.apple.com/app/id6847483819",
    android: "https://play.google.com/store/apps/details?id=ai.nearune.vicini",
    codePath: "vicini",
    // The same switches as viciniInRooms() in circle-connect.ts (read here
    // directly, so this file doesn't load Vicini's modules).
    live: () => (process.env.GROUP_ROOMS || "").trim().toLowerCase() === "on" && !["", "off"].includes((process.env.VICINI_IN_ROOMS || "").trim().toLowerCase()),
  },
};

const STATE_RE = /^[A-Za-z0-9_-]{8,128}$/;

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

/** The /j/connect page, or null when the address isn't a valid request. */
export function buildConnectPage(appId: string, state: string): string | null {
  // Own entries only, so "__proto__" or "constructor" never look like an app.
  const app = Object.hasOwn(APPS, appId) ? APPS[appId] : null;
  if (!app || !STATE_RE.test(state)) return null;
  // Nearune's own store pages, the same addresses the invite links use (server.ts).
  const nearuneIos = process.env.APP_STORE_URL || "https://apps.apple.com/app/id6815887440";
  const nearuneAndroid = GOOGLE_PLAY_URL;
  const cfg = JSON.stringify({ app: app.id, name: app.name, ret: app.returnUrl, state, codePath: app.codePath, shares: app.shares, live: app.live(), nearuneIos, nearuneAndroid })
    .replace(/</g, "\\u003c");
  return String.raw`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<title>Connect ${esc(app.name)} · Nearune</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@500;700;800&display=swap">
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; background: linear-gradient(180deg, #0B1230 0%, #1A2252 100%); color: #FFFFFF; font-family: Manrope, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    padding: calc(28px + env(safe-area-inset-top, 0px)) max(20px, env(safe-area-inset-right, 0px)) calc(32px + env(safe-area-inset-bottom, 0px)) max(20px, env(safe-area-inset-left, 0px)); }
  .wrap { max-width: 460px; margin: 0 auto; }
  .brand { font-weight: 800; letter-spacing: 0.12em; font-size: 13px; color: #C8CDEB; }
  h1 { font-size: 26px; line-height: 1.2; margin: 10px 0 8px; text-wrap: balance; }
  p { font-size: 16px; line-height: 1.5; color: #E8ECF8; margin: 0 0 14px; }
  .card { background: rgba(255,255,255,0.10); border: 1px solid rgba(255,255,255,0.22); border-radius: 20px; padding: 18px; margin-top: 16px; }
  .btn { display: flex; width: 100%; align-items: center; justify-content: center; min-height: 52px; border-radius: 999px; border: 1px solid #FFFFFF; background: #FFFFFF; color: #151A33; font: inherit; font-weight: 800; font-size: 17px; cursor: pointer; text-decoration: none; margin-top: 10px; }
  .btn.soft { background: transparent; color: #FFFFFF; border-color: rgba(255,255,255,0.4); }
  .btn[disabled] { opacity: 0.6; }
  .room { display: flex; justify-content: space-between; align-items: center; gap: 10px; width: 100%; text-align: left; padding: 14px 16px; margin-top: 10px; border-radius: 16px; border: 1px solid rgba(255,255,255,0.22); background: rgba(255,255,255,0.08); color: #FFFFFF; font: inherit; font-weight: 700; font-size: 16px; cursor: pointer; }
  .room span:last-child { color: #C8CDEB; }
  .err { color: #FF9A88; font-weight: 700; margin-top: 12px; }
  .small { font-size: 14px; color: #C8CDEB; }
</style>
</head>
<body>
<div class="wrap" id="app"><p class="small">Loading…</p></div>
<script>
(function () {
  var C = ${cfg};
  var app = document.getElementById("app");
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function head(title, text) { return '<div class="brand">NEARUNE</div><h1>' + esc(title) + '</h1>' + (text ? '<p>' + esc(text) + '</p>' : ''); }
  function back(params) {
    var q = Object.keys(params).map(function (k) { return k + "=" + encodeURIComponent(params[k]); }).join("&");
    location.href = C.ret + "?" + q;
  }
  function stores() {
    return '<a class="btn soft" href="' + esc(C.nearuneIos) + '">Nearune on the App Store</a>' +
      '<a class="btn soft" href="' + esc(C.nearuneAndroid) + '">Nearune on Google Play</a>';
  }
  function viewer(id) {
    try { var v = localStorage.getItem("sameSkyViewer:" + id); if (v === "mark" || v === "nikita") return v; } catch (e) {}
    if (id === "") { try { var l = localStorage.getItem("sameSkyViewer"); if (l === "mark" || l === "nikita") return l; } catch (e) {} }
    return null;
  }
  // The same list the Nearune home screen keeps.
  var rooms = [];
  try { rooms = JSON.parse(localStorage.getItem("nearuneRooms") || "[]") || []; } catch (e) {}
  if (!Array.isArray(rooms)) rooms = [];
  try { var my = localStorage.getItem("nearuneMyRoom"); if (my !== null && !rooms.some(function (r) { return r.id === my; })) rooms.push({ id: my }); } catch (e) {}
  rooms = rooms.filter(function (r) { return r && typeof r.id === "string" && viewer(r.id); });

  if (!C.live) {
    app.innerHTML = head("Not available yet", "Connecting " + C.name + " to Nearune isn't turned on yet. Please try again later.") +
      '<button class="btn soft" id="cancel">Back to ' + esc(C.name) + '</button>';
    document.getElementById("cancel").onclick = function () { back({ error: "unavailable", state: C.state }); };
    return;
  }
  if (!rooms.length) {
    app.innerHTML = head("Open this on your Nearune phone", "We couldn't find a Nearune room on this phone or browser. On the phone where you use Nearune, open your room, go to the Local tab, and tap Get a code under Already in a Vicini group. Then type that code in " + C.name + ".") +
      stores() + '<button class="btn soft" id="cancel">Back to ' + esc(C.name) + '</button>';
    document.getElementById("cancel").onclick = function () { back({ error: "no_room", state: C.state }); };
    return;
  }

  function roomBase(id) { return id ? "/r/" + id : ""; }
  // Each room's partner name, so the person can tell their rooms apart.
  Promise.all(rooms.map(function (r) {
    return fetch(roomBase(r.id) + "/api/state").then(function (x) { return x.ok ? x.json() : null; }, function () { return null; }).then(function (s) {
      var me = viewer(r.id), other = me === "mark" ? "nikita" : "mark";
      var p = s && s.people && s.people[other];
      // Only rooms that exist and that this person is really in.
      var mine = s && s.people && s.people[me];
      return { id: r.id, who: me, label: p && p.name ? "With " + p.name : "Your room", closed: !!(s && s.closed), ok: !!mine };
    });
  })).then(function (list) {
    list = list.filter(function (r) { return r.ok && !r.closed; });
    if (!list.length) { app.innerHTML = head("No open room", "None of the Nearune rooms on this phone can connect right now.") + '<button class="btn soft" id="cancel">Back to ' + esc(C.name) + '</button>'; document.getElementById("cancel").onclick = function () { back({ error: "no_room", state: C.state }); }; return; }
    if (list.length === 1) return ask(list[0], false);
    app.innerHTML = head("Which Nearune room?", "Pick the room whose card you want to show in " + C.name + ".") +
      list.map(function (r, i) { return '<button class="room" data-i="' + i + '"><span>' + esc(r.label) + '</span><span>›</span></button>'; }).join("") +
      '<button class="btn soft" id="cancel">Cancel</button>';
    Array.prototype.forEach.call(app.querySelectorAll(".room"), function (b) { b.onclick = function () { ask(list[+b.getAttribute("data-i")], true); }; });
    document.getElementById("cancel").onclick = function () { back({ error: "cancelled", state: C.state }); };
  });

  function ask(room, many) {
    app.innerHTML = head("Show your Nearune card in " + C.name + "?", "") +
      '<div class="card"><p>' + esc(C.shares) + '</p>' + (many ? '<p class="small">From your room: ' + esc(room.label) + '</p>' : '') +
      '<p class="small">You can disconnect any time in either app.</p>' +
      '<button class="btn" id="allow">Allow</button><button class="btn soft" id="cancel">Not now</button><div class="err" id="err"></div></div>';
    document.getElementById("cancel").onclick = function () { back({ error: "cancelled", state: C.state }); };
    document.getElementById("allow").onclick = function () {
      var b = this; b.disabled = true; document.getElementById("err").textContent = "";
      fetch(roomBase(room.id) + "/api/" + C.codePath, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ who: room.who, action: "code" }) })
        .then(function (x) { return x.json().catch(function () { return {}; }); })
        .then(function (d) {
          if (d && d.code) { app.innerHTML = head("Connecting…", "Taking you back to " + C.name + "."); back({ code: d.code, state: C.state }); return; }
          b.disabled = false;
          document.getElementById("err").textContent = d && d.on === false ? "This room can't connect yet. Both people need to have joined it." : "That didn't work. Please try again.";
        }, function () { b.disabled = false; document.getElementById("err").textContent = "No connection. Please try again."; });
    };
  }
})();
</script>
</body>
</html>`;
}
