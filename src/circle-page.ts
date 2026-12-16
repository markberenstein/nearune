// Vicini (Nearune's group app) — the web page (Stage 1). One page for /circle, /c/<id>
// and /c/<id>/j/<token>; the script below picks the view from the address.
// API lives in src/circle.ts. `head`: the link preview (src/circle-card.ts).
import { RINGS } from "./circle-card";

export function buildCirclePageHtml(head = ""): string {
  return String.raw`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Vicini</title>
${head}
<meta name="robots" content="noindex, nofollow">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap">
<style>
  :root { color-scheme: dark; --bg:#0B1230; --surface:#1A2252; --surface2:#232C63; --ink:#FFFFFF; --ink-soft:#C3C9E6; --line:rgba(255,255,255,0.22); --accent:#FFFFFF; --on-accent:#151A33; --friend:#FFD25A; --on-friend:#2A1B05; --danger:#FF9A88; --ok:#8FE3B0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; }
  body { background: var(--bg); color: var(--ink); font-family: Manrope, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; font-size: 16px; line-height: 1.45; min-height: 100vh;
    padding: env(safe-area-inset-top, 0px) max(16px, env(safe-area-inset-right, 0px)) calc(32px + env(safe-area-inset-bottom, 0px)) max(16px, env(safe-area-inset-left, 0px)); }
  .wrap { max-width: 560px; margin: 0 auto; }
  header.top { display: flex; align-items: center; gap: 10px; padding: 18px 0 8px; }
  header.top a.back { color: var(--ink-soft); text-decoration: none; font-weight: 700; font-size: 15px; }
  .brand { font-weight: 800; letter-spacing: 0.02em; font-size: 15px; color: var(--ink-soft); }
  .logo { display: inline-flex; align-items: center; gap: 10px; font-weight: 800; font-size: 24px; letter-spacing: -0.01em; color: var(--ink); }
  .logo svg { width: 38px; height: 38px; display: block; }
  .logo small { font-size: 14px; font-weight: 600; color: var(--ink-soft); letter-spacing: 0; }
  .cityBox { position: relative; }
  .cityBox input { padding-right: 132px; }
  .cityBox button { position: absolute; right: 5px; top: 50%; transform: translateY(-50%); height: 38px; padding: 0 12px; border: 0; border-radius: 9px; background: var(--ink); color: var(--on-accent); font: inherit; font-weight: 800; font-size: 14px; cursor: pointer; }
  .cityBox button:disabled { opacity: 0.6; }
  select.lang { width: 100%; font: inherit; font-size: 16px; padding: 12px; border-radius: 12px; border: 1px solid var(--line); background: #1A2252; color: #fff; }
  .places { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-top: 14px; }
  .places.four { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .places button { min-height: 72px; padding: 8px 4px; border-radius: 14px; border: 1px solid rgba(255,255,255,0.45); background: rgba(10,16,42,0.55); color: #fff; font: inherit; font-weight: 800; font-size: 13px; line-height: 1.25; cursor: pointer; }
  .places button span { display: block; font-size: 20px; }
  .places button[aria-pressed=true] { background: var(--ink); color: var(--on-accent); }
  .split { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 12px; }
  .shot { position: relative; margin-top: 10px; border-radius: 14px; overflow: hidden; background: var(--surface2); min-height: 120px; }
  .shot img, .shot video { display: block; width: 100%; }
  .shot.square { aspect-ratio: 1; }
  .shot.square img { height: 100%; object-fit: cover; }
  .shot svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .hit { display: flex; gap: 12px; align-items: center; margin-top: 12px; }
  .hit img { border-radius: 8px; }
  #wBody a { color: inherit; }
  .names { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 10px; }
  .names button { flex: none; min-height: 40px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--line); background: var(--surface2); color: var(--ink); font: inherit; font-weight: 800; font-size: 14px; cursor: pointer; }
  .names button[aria-pressed=true] { background: var(--ink); color: var(--on-accent); border-color: var(--ink); }
  .carousel:focus-visible { outline: 2px solid var(--friend); outline-offset: 4px; border-radius: 18px; }
  h1 { font-size: 26px; line-height: 1.2; margin: 6px 0 4px; text-wrap: balance; }
  h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.1em; color: var(--ink-soft); margin: 26px 0 10px; font-weight: 800; }
  p.sub { color: var(--ink-soft); margin: 0 0 12px; }
  .card { background: rgba(20,28,70,0.72); -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); border: 1px solid var(--line); border-radius: 18px; padding: 16px; }
  .q { font-size: 20px; font-weight: 700; line-height: 1.35; margin: 4px 0 12px; text-wrap: balance; }
  label { display: block; font-weight: 700; font-size: 14px; margin: 14px 0 6px; }
  input[type=text], textarea { width: 100%; font: inherit; color: var(--ink); background: var(--surface2); border: 1px solid var(--line); border-radius: 12px; padding: 12px; }
  textarea { min-height: 96px; resize: vertical; }
  input::placeholder, textarea::placeholder { color: #9AA3CF; }
  .btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; font: inherit; font-weight: 800; border-radius: 999px; padding: 12px 20px; border: 1px solid var(--accent); background: var(--accent); color: var(--on-accent); cursor: pointer; text-decoration: none; }
  .btn.ghost { background: transparent; color: var(--ink); border-color: var(--line); }
  .btn.danger { background: transparent; color: var(--danger); border-color: var(--danger); }
  .btn.wide { width: 100%; }
  .btn[disabled] { opacity: 0.55; cursor: default; }
  .row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
  .err { color: var(--danger); font-weight: 700; margin-top: 10px; min-height: 1em; }
  .types { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .type { text-align: center; padding: 12px 6px; border-radius: 14px; border: 1px solid var(--line); background: var(--surface2); color: var(--ink); font: inherit; cursor: pointer; }
  .type b { display: block; font-size: 15px; }
  .type span { display: block; font-size: 12px; color: var(--ink-soft); }
  .type[aria-pressed=true] { background: var(--accent); color: var(--on-accent); border-color: var(--accent); }
  .type[aria-pressed=true] span { color: var(--on-accent); }
  .tiles { display: grid; gap: 10px; }
  a.tile { display: flex; justify-content: space-between; align-items: center; gap: 10px; text-decoration: none; color: var(--ink); }
  a.tile .nm { font-weight: 800; font-size: 17px; }
  .pill { display: inline-block; font-size: 12px; font-weight: 800; padding: 3px 9px; border-radius: 999px; background: var(--surface2); color: var(--ink-soft); border: 1px solid var(--line); white-space: nowrap; }
  .pill.ok { color: var(--on-friend); background: var(--friend); border-color: var(--friend); }
  .answers { display: grid; gap: 10px; }
  .ans { background: var(--surface2); border-radius: 14px; padding: 12px; }
  .ans .who { font-weight: 800; font-size: 14px; color: var(--friend); margin-bottom: 2px; }
  .ans .txt { white-space: pre-wrap; overflow-wrap: anywhere; }
  .muted { color: var(--ink-soft); font-size: 14px; }
  .carousel { display: grid; grid-auto-flow: column; grid-auto-columns: 82%; gap: 12px; overflow-x: auto; scroll-snap-type: x mandatory; padding-bottom: 8px; -webkit-overflow-scrolling: touch; }
  .carousel::-webkit-scrollbar { height: 6px; }
  .carousel::-webkit-scrollbar-thumb { background: var(--line); border-radius: 3px; }
  .mcard { scroll-snap-align: start; min-width: 0; position: relative; overflow: hidden; background-color: var(--surface); }
  .mcard .btn.danger { background: rgba(10,16,42,0.55); }
  .mcard .pill { background: rgba(10,16,42,0.35); }
  .mcard .pill.ok { background: var(--friend); }
  /* Your own live sky behind the whole group page, like Nearune and Alba. */
  #skyBg { position: fixed; inset: 0; z-index: -1; background: var(--bg); transition: background 0.6s; }
  .mcard .nm { font-size: 20px; font-weight: 800; overflow-wrap: anywhere; }
  .mcard .city { color: var(--ink-soft); font-size: 14px; margin-bottom: 12px; overflow-wrap: anywhere; }
  .mcard .big { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; }
  .mcard .time { font-size: 30px; font-weight: 800; font-variant-numeric: tabular-nums; }
  .mcard .wx { font-size: 22px; font-weight: 700; white-space: nowrap; }
  .mcard .foot { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-top: 14px; flex-wrap: wrap; }
  .dots { display: flex; justify-content: center; gap: 6px; margin-top: 6px; }
  .dots i { width: 7px; height: 7px; border-radius: 50%; background: var(--line); }
  .dots i.on { background: var(--ink); }
  .linkbox { font-size: 14px; color: var(--ink-soft); background: var(--surface2); border-radius: 10px; padding: 10px; overflow-wrap: anywhere; margin: 10px 0; user-select: all; }
  .invite { margin-top: 14px; }
  .callout { background: var(--friend); color: var(--on-friend); border-radius: 14px; padding: 12px 14px; font-weight: 700; }
  .callout b { font-weight: 800; }
  .invite .row { margin-top: 12px; }
  .btn.add { flex: 1 1 200px; font-size: 18px; padding: 16px 22px; }
  .confirm { margin-top: 10px; padding: 12px; border-radius: 12px; border: 1px solid var(--danger); }
  .center { text-align: center; }
  .paused { margin-top: 16px; border-color: var(--friend); }
  .wheelbox { display: flex; flex-direction: column; align-items: center; margin: 14px 0; }
  .ptr { width: 0; height: 0; border: 10px solid transparent; border-top: 14px solid var(--friend); border-bottom: 0; margin-bottom: 6px; }
  .wheel { position: relative; width: 264px; height: 264px; transform: rotate(var(--turn, 0deg)); }
  .wheel::before { content: ""; position: absolute; inset: 38px; border: 1px solid var(--line); border-radius: 50%; }
  .disc { position: absolute; width: 76px; height: 76px; border-radius: 50%; border: 1px solid var(--line); background: var(--surface); display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 13px; overflow: hidden; transform: rotate(calc(-1 * var(--turn, 0deg))); }
  .disc span { padding: 0 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .disc.on { border: 3px solid var(--friend); }
  .orig { background: none; border: 0; padding: 6px 0 0; color: var(--ink); opacity: .85; font: inherit; font-size: 13.5px; text-decoration: underline; cursor: pointer; }
  .flag { text-align: right; margin-bottom: 9px; }
  .flag span { position: relative; display: inline-block; background: #FFD166; color: #3A2600; font-weight: 800; font-size: 12.5px; padding: 5px 10px; border-radius: 10px; }
  .flag span::after { content: ""; position: absolute; right: 40px; top: 100%; border: 7px solid transparent; border-top: 8px solid #FFD166; border-bottom: 0; }
  .curtain { position: relative; height: 170px; border-radius: 18px; border: 2px solid #FFD166; margin-top: 12px; display: flex; align-items: center; justify-content: center; background: repeating-linear-gradient(90deg, #6B1533 0 18px, #8C2046 18px 36px); font-size: 64px; font-weight: 800; color: #FFD166; width: 100%; cursor: pointer; font-family: inherit; }
  .gchoice { display: block; width: 100%; text-align: left; margin-top: 8px; padding: 13px 14px; border-radius: 14px; border: 1px solid var(--line); background: transparent; color: var(--ink); font: inherit; font-weight: 600; cursor: pointer; }
  .gchoice.truth { background: #FFD166; color: #3A2600; border-color: #FFD166; }
  .wheel.go, .wheel.go .disc { transition: transform 4.2s cubic-bezier(0.22, 0.7, 0.2, 1); }
  [hidden] { display: none !important; }
</style>
</head>
<body>
<div id="skyBg" aria-hidden="true"></div>
<div class="wrap" id="app"><p class="muted" style="padding-top:40px">Loading…</p></div>
<script>
(function () {
  var LS = "nearuneCircle.v1";
  function loadStore() { try { var s = JSON.parse(localStorage.getItem(LS) || "{}"); if (!s.groups) s.groups = {}; return s; } catch (e) { return { groups: {} }; } }
  function saveStore(s) { try { localStorage.setItem(LS, JSON.stringify(s)); } catch (e) {} }
  var store = loadStore();
  var app = document.getElementById("app");
  var refreshTimer = null;

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function logo(small) { return '<span class="logo"><svg viewBox="0 0 532 505" aria-hidden="true">${RINGS}</svg><span>Vicini' + (small ? ' <small>' + small + '</small>' : '') + '</span></span>'; }
  var TYPE_LABEL = { friends: "Friends", family: "Family", thruple: "Thruple" };
  function keyFor(id) { var g = store.groups[id]; return g ? g.mid + ":" + g.secret : ""; }
  function api(method, path, data, id) {
    var h = { "content-type": "application/json" };
    if (id && keyFor(id)) h["x-circle-key"] = keyFor(id);
    // A server that never answers must not leave a button stuck.
    var stop = window.AbortController ? new AbortController() : null, timer = setTimeout(function () { if (stop) stop.abort(); }, method === "POST" ? 30000 : 15000);
    return fetch(path, { method: method, headers: h, body: data ? JSON.stringify(data) : undefined, credentials: "same-origin", signal: stop ? stop.signal : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, data: d }; }); })
      .catch(function () { return { ok: false, status: 0, data: { error: "Can’t reach Vicini. Check your connection and try again." } }; })
      .then(function (x) { clearTimeout(timer); return x; });
  }
  function go(path) { history.pushState({}, "", path); route(); }
  window.addEventListener("popstate", route);
  function forget(id) { delete store.groups[id]; saveStore(store); }

  function wxIcon(w) {
    if (!w) return "";
    var c = w.code, night = w.isDay === false;
    if (c === 0) return night ? "🌙" : "☀️";
    if (c <= 3) return night ? "☁️" : "⛅";
    if (c === 45 || c === 48) return "🌫️";
    if (c >= 51 && c <= 67) return "🌧️";
    if (c >= 71 && c <= 77) return "❄️";
    if (c >= 80 && c <= 82) return "🌦️";
    if (c >= 85 && c <= 86) return "🌨️";
    if (c >= 95) return "⛈️";
    return "🌡️";
  }
  // Sky gradient for a member, the way Nearune paints it: dawn and dusk run
  // top -> bottom -> glow; day and night add a soft glow at the top. The
  // scrim (navy) keeps white text readable on bright skies.
  function skyCss(sky) {
    if (!sky) return "";
    var layers = [];
    if (sky.scrim) layers.push("linear-gradient(rgba(10,16,42," + sky.scrim + "), rgba(10,16,42," + sky.scrim + "))");
    if (sky.phase === "dawn" || sky.phase === "dusk") {
      layers.push("linear-gradient(180deg, " + sky.top + " 0%, " + sky.bottom + " 60%, " + sky.glow + " 100%)");
    } else {
      layers.push("radial-gradient(circle at 50% 0%, " + sky.glow + "55 0%, transparent 65%)");
      layers.push("linear-gradient(180deg, " + sky.top + " 0%, " + sky.bottom + " 100%)");
    }
    return layers.join(", ");
  }
  function setPageSky(sky) {
    var el = document.getElementById("skyBg");
    if (el) el.style.background = sky ? skyCss(sky) : "";
  }
  function localTime(tz) {
    try { return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", timeZone: tz || undefined }).format(new Date()); }
    catch (e) { return ""; }
  }

  // ---- views ----
  function home() {
    var ids = Object.keys(store.groups);
    var tiles = ids.map(function (id) {
      var g = store.groups[id];
      return '<a class="card tile" href="/c/' + id + '" data-nav><span class="nm">' + esc(g.name) + '</span><span class="pill">' + esc(TYPE_LABEL[g.groupType] || "Group") + '</span></a>';
    }).join("");
    app.innerHTML =
      '<header class="top"><span class="brand">VICINI</span></header>' +
      '<h1>One question a day, for your whole circle</h1>' +
      '<p class="sub">Up to 6 people answer the same question, then see everyone’s answers, local time and weather.</p>' +
      (ids.length ? '<h2>Your groups</h2><div class="tiles">' + tiles + '</div>' : '') +
      '<h2>Start</h2>' +
      '<button class="btn wide" id="startBtn">Start a group</button>' +
      '<h2>Got an invite?</h2>' +
      '<div class="card"><label for="pasteIn">Paste your invite link</label><input type="text" id="pasteIn" placeholder="nearune.ai/c/…" autocomplete="off">' +
      '<div class="row" style="margin-top:10px"><button class="btn ghost" id="pasteGo">Open invite</button></div><div class="err" id="pasteErr"></div></div>' + legalLinks();
    document.getElementById("startBtn").onclick = function () { go("/vicini?new=1"); };
    document.getElementById("pasteGo").onclick = function () {
      var v = document.getElementById("pasteIn").value.trim();
      var m = v.match(/\/c\/([a-z0-9]{10})\/j\/([a-z0-9]{16})/);
      if (!m) { document.getElementById("pasteErr").textContent = "That doesn’t look like a Vicini invite link."; return; }
      go("/c/" + m[1] + "/j/" + m[2]);
    };
    navLinks();
  }

  function placeAndNameFields(prefix) {
    return '<label for="' + prefix + 'Name">Your name</label><input type="text" id="' + prefix + 'Name" maxlength="40" placeholder="What your group calls you" autocomplete="given-name">' +
      '<label for="' + prefix + 'City">Your city</label><div class="cityBox"><input type="text" id="' + prefix + 'City" maxlength="80" placeholder="City, country" autocomplete="off"><button type="button" id="' + prefix + 'Here">📍 Locate me</button></div><p class="muted" id="' + prefix + 'CityNote" style="margin:6px 0 0"></p><div id="' + prefix + 'CityList"></div>';
  }

  // City filled in like Nearune's sign-up: what this browser used last, or the
  // city of the internet connection. Typing brings up a "which one?" list.
  function wireCity(prefix) {
    var inp = document.getElementById(prefix + "City"), note = document.getElementById(prefix + "CityNote"), list = document.getElementById(prefix + "CityList"), nm = document.getElementById(prefix + "Name");
    var touched = false, timer = null, me = null;
    try { me = JSON.parse(localStorage.getItem("viciniMe") || localStorage.getItem("nearuneProfile") || "null"); } catch (e) {}
    if (me && me.name && !nm.value) nm.value = me.name;
    if (me && me.location) inp.value = me.location;
    else {
      note.textContent = "Finding your city…";
      api("GET", "/api/ip-city").then(function (r) {
        if (touched) return;
        var label = (r.ok && r.data.label) || "";
        if (label) inp.value = label;
        note.textContent = label ? "Our best guess from your internet connection. Not right? Just type over it." : "";
      }, function () { note.textContent = ""; });
    }
    // Only when tapped. Rounded to about a kilometer, used once, not kept.
    var here = document.getElementById(prefix + "Here");
    here.onclick = function () {
      var before = inp.value;
      var done = function (label, why) {
        here.disabled = false; here.textContent = "📍 Locate me";
        if (inp.value !== before) return;
        if (label) { touched = true; inp.value = label; list.innerHTML = ""; note.textContent = ""; } else note.textContent = why;
      };
      if (!navigator.geolocation) return done("", "Couldn’t find your city. Type it instead.");
      here.disabled = true; here.textContent = "Finding…"; list.innerHTML = "";
      navigator.geolocation.getCurrentPosition(function (p) {
        api("GET", "/api/reverse-geo?lat=" + p.coords.latitude.toFixed(2) + "&lon=" + p.coords.longitude.toFixed(2)).then(function (r) { done((r.ok && r.data.label) || "", "Couldn’t find your city. Type it instead."); });
      }, function (e) { done("", e && e.code === 1 ? "Location is off for this page. Type your city instead." : "Couldn’t find your city. Type it instead."); }, { timeout: 12000, maximumAge: 3600000 });
    };
    inp.addEventListener("input", function () {
      touched = true; note.textContent = ""; list.innerHTML = ""; clearTimeout(timer);
      var v = inp.value.trim();
      if (v.length < 3) return;
      timer = setTimeout(function () {
        api("GET", "/api/geo?location=" + encodeURIComponent(v)).then(function (r) {
          if (!r.ok || inp.value.trim() !== v) return;
          var ps = (r.data.places || []).map(function (p) { return p.label; });
          if (ps.length === 1 && ps[0] === v) return;
          if (ps.length && r.data.suggested) note.textContent = "Did you mean:";
          ps.forEach(function (p) {
            var b = document.createElement("button"); b.type = "button"; b.className = "btn ghost wide"; b.style.marginTop = "6px"; b.textContent = p;
            b.onclick = function () { inp.value = p; list.innerHTML = ""; note.textContent = ""; };
            list.appendChild(b);
          });
        }, function () {});
      }, 500);
    });
  }
  // Tapping a box selects what's in it; Enter goes to the next one, and on the last one presses the button.
  function wireForm(ids, btn, err) {
    app.addEventListener("input", function () { var e = document.getElementById(err); if (e) e.textContent = ""; });
    ids.forEach(function (id, i) {
      var el = document.getElementById(id);
      el.setAttribute("enterkeyhint", i < ids.length - 1 ? "next" : "go");
      el.addEventListener("focus", function () { setTimeout(function () { if (document.activeElement === el) el.select(); }, 0); });
      el.addEventListener("keydown", function (e) {
        if (e.key !== "Enter" || e.isComposing) return;
        e.preventDefault();
        if (i < ids.length - 1) document.getElementById(ids[i + 1]).focus(); else { el.blur(); document.getElementById(btn).click(); }
      });
    });
  }
  // What's still empty: says so and goes there.
  function missing(pairs, err) {
    for (var i = 0; i < pairs.length; i++) if (!val(pairs[i][0])) { err.textContent = pairs[i][1]; document.getElementById(pairs[i][0]).focus(); return true; }
    return false;
  }
  // What members wrote and the questions come translated from the server.
  var LANGS = [["en","English"],["es","Español"],["hi","हिन्दी"],["fr","Français"],["de","Deutsch"],["pt","Português"],["it","Italiano"],["zh","中文"],["ja","日本語"],["ko","한국어"],["ar","العربية"],["fa","فارسی"],["ru","Русский"],["bn","বাংলা"],["pa","ਪੰਜਾਬੀ"],["gu","ગુજરાતી"],["mr","मराठी"],["ta","தமிழ்"],["te","తెలుగు"],["ur","اردو"],["nl","Nederlands"],["pl","Polski"],["tr","Türkçe"],["vi","Tiếng Việt"],["th","ไทย"],["id","Bahasa Indonesia"],["tl","Filipino"],["el","Ελληνικά"],["he","עברית"],["sv","Svenska"],["no","Norsk"],["uk","Українська"],["ro","Română"],["cs","Čeština"],["sw","Kiswahili"]];
  // The browser's language until they choose: "pt-BR" is "pt".
  var myLang = (function () {
    var saved = ""; try { saved = localStorage.getItem("viciniLang") || ""; } catch (e) {}
    var base = String(saved || navigator.language || "en").toLowerCase().split(/[-_]/)[0];
    base = { nb: "no", nn: "no", fil: "tl", iw: "he", "in": "id" }[base] || base;
    return LANGS.some(function (l) { return l[0] === base; }) ? base : "en";
  })();
  function langField(prefix) {
    return '<label for="' + prefix + 'Lang">🌐 Your language</label><select class="lang" id="' + prefix + 'Lang">' +
      LANGS.map(function (l) { return '<option value="' + l[0] + '"' + (l[0] === myLang ? " selected" : "") + '>' + l[1] + '</option>'; }).join("") + '</select>' +
      '<p class="muted" style="margin:6px 0 0">You read questions and everyone’s answers in this language.</p>';
  }
  function wireLang(prefix) {
    document.getElementById(prefix + "Lang").onchange = function () { myLang = this.value; try { localStorage.setItem("viciniLang", myLang); } catch (e) {} };
  }
  function langPicker(s) {
    return '<label for="langSel" style="margin-top:24px">🌐 Questions and answers in</label><select id="langSel" style="font:inherit;font-size:16px;padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:#1A2252;color:#fff;max-width:100%">' +
      LANGS.map(function (l) { return '<option value="' + l[0] + '"' + (l[0] === s.lang ? " selected" : "") + '>' + l[1] + '</option>'; }).join("") + '</select>';
  }
  function rememberMe(prefix) { try { localStorage.setItem("viciniMe", JSON.stringify({ name: val(prefix + "Name"), location: val(prefix + "City") })); } catch (e) {} }

  function createForm() {
    var type = "friends";
    app.innerHTML =
      '<header class="top"><a class="back" href="/vicini" data-nav>‹ Vicini</a></header>' +
      '<h1>Start a group</h1><p class="sub">You can invite the others next.</p>' +
      '<div class="card">' + langField("c") +
      '<label>Who is it for?</label><div class="flag"><span>There’s more fun with three</span></div><div class="types">' +
      '<button class="type" data-t="friends" aria-pressed="true"><b>Friends</b><span>up to 6</span></button>' +
      '<button class="type" data-t="family" aria-pressed="false"><b>Family</b><span>up to 6</span></button>' +
      '<button class="type" data-t="thruple" aria-pressed="false"><b>Thruple</b><span>3 partners</span></button></div><p class="muted" id="adultNote" style="margin:8px 0 0" hidden>For three partners, 18 and older.</p>' +
      '<label for="gName">Group name</label><input type="text" id="gName" maxlength="40" placeholder="e.g. The Sunday crew">' +
      placeAndNameFields("c") +
      '<div style="margin-top:16px"><button class="btn wide" id="createBtn">Start 30 days free</button></div><div class="err" id="createErr"></div><p class="sub" style="margin-top:14px"><strong>30 days free.</strong> No payment details needed. You won’t be asked to pay until after the 30th day.</p><p class="muted">After that, it’s $4.99 a month for the whole group, paid by one of you. Nothing renews by itself.</p></div>';
    Array.prototype.forEach.call(app.querySelectorAll(".type"), function (b) {
      b.onclick = function () {
        type = b.getAttribute("data-t");
        document.getElementById("adultNote").hidden = type !== "thruple";
        Array.prototype.forEach.call(app.querySelectorAll(".type"), function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      };
    });
    wireCity("c"); wireLang("c"); wireForm(["gName", "cName", "cCity"], "createBtn", "createErr");
    document.getElementById("createBtn").onclick = function () {
      var btn = this, err = document.getElementById("createErr"); err.textContent = "";
      if (missing([["gName", "Give your group a name."], ["cName", "Add the name your group calls you."], ["cCity", "Add your city."]], err)) return;
      btn.disabled = true; btn.textContent = "Starting…";
      api("POST", "/circle/api/create", { groupType: type, groupName: val("gName"), memberName: val("cName"), location: val("cCity"), lang: myLang }).then(function (r) {
        btn.disabled = false; btn.textContent = "Start 30 days free";
        if (!r.ok) { err.textContent = r.data.error || "Couldn’t start the group."; return; }
        store.groups[r.data.id] = { mid: r.data.mid, secret: r.data.secret, name: r.data.name, groupType: type };
        saveStore(store);
        rememberMe("c");
        go("/c/" + r.data.id + "?new=1");
      });
    };
    navLinks();
  }
  function val(id) { var el = document.getElementById(id); return el ? el.value.trim() : ""; }

  // From "Open" in a Nearune room: you're already a member, so no form.
  function openView(id, code) {
    if (store.groups[id]) { history.replaceState({}, "", "/c/" + id); return groupView(id); }
    app.innerHTML = '<p class="muted" style="padding-top:40px">Opening your group…</p>';
    api("POST", "/circle/api/g/" + id + "/open", { code: code }).then(function (r) {
      if (!r.ok) {
        app.innerHTML = '<header class="top"><a class="back" href="/vicini" data-nav>‹ Vicini</a></header><h1>This link can’t be used</h1><p class="sub">' + esc(r.data.error || "Try again.") + '</p>';
        return navLinks();
      }
      store.groups[id] = { mid: r.data.mid, secret: r.data.secret, name: r.data.name, groupType: r.data.groupType };
      saveStore(store);
      history.replaceState({}, "", "/c/" + id);
      groupView(id);
    });
  }

  function joinView(id, token) {
    if (store.groups[id]) { history.replaceState({}, "", "/c/" + id); return groupView(id); }
    app.innerHTML = '<p class="muted" style="padding-top:40px">Opening invite…</p>';
    api("GET", "/circle/api/g/" + id + "/preview?token=" + token).then(function (r) {
      var head = '<header class="top"><a class="back" href="/vicini" data-nav>‹ Vicini</a></header>';
      if (!r.ok) {
        app.innerHTML = head + '<h1>This invite can’t be used</h1><p class="sub">' + esc(r.data.error || "Ask for a new link.") + '</p>';
        return navLinks();
      }
      var p = r.data;
      var label = TYPE_LABEL[p.groupType] || "Group";
      if (p.full) {
        app.innerHTML = head + '<h1>' + esc(p.name) + ' is full</h1><p class="sub">' + esc(label) + ' groups hold ' + p.max + ' people, and all ' + p.max + ' spots are taken.</p>';
        return navLinks();
      }
      app.innerHTML = head + logo("by Nearune") +
        '<h1 style="margin-top:16px">Join ' + esc(p.name) + '</h1>' +
        '<p class="sub">' + esc(p.from) + ' invited you · ' + esc(label) + ' · ' + p.count + ' of ' + p.max + '</p>' +
        '<p class="muted">Already in: ' + p.members.map(esc).join(", ") + '</p>' + (p.groupType === "thruple" ? '<p class="muted">For three partners, 18 and older.</p>' : '') +
        '<div class="card">' + langField("j") + placeAndNameFields("j") +
        '<div style="margin-top:16px"><button class="btn wide" id="joinBtn">Join group</button></div><div class="err" id="joinErr"></div></div>';
      wireCity("j"); wireLang("j"); wireForm(["jName", "jCity"], "joinBtn", "joinErr");
      document.getElementById("joinBtn").onclick = function () {
        var btn = this, err = document.getElementById("joinErr"); err.textContent = "";
        if (missing([["jName", "Add the name your group calls you."], ["jCity", "Add your city."]], err)) return;
        btn.disabled = true; btn.textContent = "Joining…";
        api("POST", "/circle/api/g/" + id + "/join", { token: token, memberName: val("jName"), location: val("jCity"), lang: myLang }).then(function (r2) {
          btn.disabled = false; btn.textContent = "Join group";
          if (!r2.ok) { err.textContent = r2.data.error || "Couldn’t join."; return; }
          store.groups[id] = { mid: r2.data.mid, secret: r2.data.secret, name: r2.data.name, groupType: p.groupType };
          saveStore(store); rememberMe("j");
          go("/c/" + id);
        });
      };
      navLinks();
    });
  }

  // ---- one member's Local, Puzzle and Never Have I Ever ----
  var PLACES = [["local", "📍", "Local"], ["puzzle", "🧩", "Puzzle"], ["never", "🙈", "Never Have I Ever"]];
  function placeButtons(mid, on) {
    return '<div class="places' + (on ? ' four' : '') + '">' + (on ? [["today", "☀️", "Today"]] : []).concat(PLACES).map(function (p) { return '<button type="button" data-see="' + p[0] + '" data-who="' + esc(mid) + '"' + (on ? ' aria-pressed="' + (on === p[0]) + '"' : "") + '><span aria-hidden="true">' + p[1] + '</span>' + p[2] + '</button>'; }).join("") + '</div>';
  }
  // Everyone's name on top, yours last: only "You" at first, and one more for each person who joins.
  function people(s, who, see) {
    return '<div class="names" id="people">' + s.members.filter(function (x) { return x.id !== s.me; }).concat(s.members.filter(function (x) { return x.id === s.me; })).map(function (x) { return '<button type="button" data-see="' + see + '" data-who="' + esc(x.id) + '" aria-pressed="' + (x.id === who) + '">' + (x.id === s.me ? "You" : esc(x.name)) + '</button>'; }).join("") + '</div>';
  }
  function wirePlaces(id) {
    Array.prototype.forEach.call(app.querySelectorAll("[data-see]"), function (b) { b.onclick = function () {
      var see = b.getAttribute("data-see"), who = b.getAttribute("data-who");
      // Your own Today is the group's page.
      go("/c/" + id + (see === "today" && who === store.groups[id].mid ? "" : "?see=" + see + "&who=" + who)); window.scrollTo(0, 0);
    }; });
    var on = app.querySelector("#people [aria-pressed=true]"); if (on) on.parentNode.scrollLeft = on.offsetLeft - on.parentNode.offsetLeft - 60;
  }
  // Pictures and videos open only with your own key, so they're fetched, not linked.
  var kept = {};
  function media(id, path, done) {
    if (kept[id + path]) return done(kept[id + path]);
    fetch("/circle/api/g/" + id + "/" + path, { headers: { "x-circle-key": keyFor(id) || "" }, credentials: "same-origin" })
      .then(function (r) { return r.ok ? r.blob() : null; }).then(function (b) { if (b) kept[id + path] = URL.createObjectURL(b); done(b ? kept[id + path] : ""); }).catch(function () { done(""); });
  }
  // The same jigsaw as the app: 20 pieces, 5 across and 4 down, opened in the same order.
  var ORDER = [12, 7, 11, 13, 6, 8, 16, 2, 17, 10, 14, 1, 18, 5, 9, 3, 15, 0, 19, 4];
  function jigsaw(open) {
    var cols = 5, rows = 4, w = 100, hh = 125, K = 100, all = "", closed = "", shown = ORDER.slice(0, open);
    function sign(a, b, c) { var x = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return x - Math.floor(x) < 0.5 ? 1 : -1; }
    function f(n) { return Math.round(n * 10) / 10; }
    function edge(x0, y0, x1, y1, out) {
      if (!out) return " L" + f(x1) + " " + f(y1);
      var L = Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0)), dx = (x1 - x0) / L, dy = (y1 - y0) / L;
      function p(t, u) { var a = L / 2 + (t - 0.5) * K, b = u * K * out; return f(x0 + dx * a + dy * b) + " " + f(y0 + dy * a - dx * b); }
      return " L" + p(0.37, 0) + " C" + p(0.42, 0) + " " + p(0.4, 0.12) + " " + p(0.36, 0.17) + " C" + p(0.3, 0.26) + " " + p(0.4, 0.34) + " " + p(0.5, 0.34) +
        " C" + p(0.6, 0.34) + " " + p(0.7, 0.26) + " " + p(0.64, 0.17) + " C" + p(0.6, 0.12) + " " + p(0.58, 0) + " " + p(0.63, 0) + " L" + f(x1) + " " + f(y1);
    }
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      var x0 = c * w, y0 = r * hh, x1 = x0 + w, y1 = y0 + hh;
      var d = "M" + x0 + " " + y0 + edge(x0, y0, x1, y0, r > 0 ? -sign(r - 1, c, 1) : 0) + edge(x1, y0, x1, y1, c < cols - 1 ? sign(r, c, 2) : 0) + edge(x1, y1, x0, y1, r < rows - 1 ? sign(r, c, 1) : 0) + edge(x0, y1, x0, y0, c > 0 ? -sign(r, c - 1, 2) : 0) + " Z";
      all += d + " ";
      if (shown.indexOf(r * cols + c) < 0) closed += '<path d="' + d + '" fill="#2A3470"/>';
    }
    return '<svg viewBox="0 0 500 500" aria-hidden="true">' + closed + '<path d="' + all + '" fill="none" stroke="#fff" stroke-opacity="0.7" stroke-width="1.4"/></svg>';
  }
  function safeUrl(u) { return /^https:[/][/]/.test(u || "") ? esc(u) : ""; }
  function linkTo(u, words) { return safeUrl(u) ? '<a href="' + safeUrl(u) + '" target="_blank" rel="noopener noreferrer">' + words + '</a>' : words; }

  function worldView(id, see, who) {
    if (!store.groups[id]) return groupView(id);
    var here = location.search, tries = 0, s = null, d = null;
    var still = function () { return location.pathname === "/c/" + id && location.search === here; };
    app.innerHTML = '<p class="muted" style="padding-top:40px">Opening…</p>';
    var path = { today: "state", local: "local", puzzle: "puzzle", never: "nhie" }[see];
    function load() { var st = api("GET", "/circle/api/g/" + id + "/state", null, id); return Promise.all([st, see === "today" ? st : api("GET", "/circle/api/g/" + id + "/" + path, null, id)]); }
    load().then(function (rs) {
      if (!still()) return;
      if (!rs[0].ok || !rs[1].ok) {
        app.innerHTML = '<header class="top"><a class="back" href="/c/' + id + '" data-nav>‹ Back to the group</a></header><h1>Couldn’t open this</h1><p class="sub">' + esc((rs[0].ok ? rs[1] : rs[0]).data.error || "Try again.") + '</p>';
        return navLinks();
      }
      s = rs[0].data; d = rs[1].data; draw();
    });
    function again() {
      clearTimeout(refreshTimer);
      // Soon while something is still on its way, otherwise every 30 seconds, so a new person's name shows up.
      refreshTimer = setTimeout(function () {
        load().then(function (rs) {
          var a = document.activeElement, typing = a && a.tagName === "INPUT" && a.value, v = app.querySelector("video");
          if (!still()) return;
          if (rs[0].ok && rs[1].ok && !typing && !document.getElementById("pzShot") && !(v && !v.paused)) { s = rs[0].data; d = rs[1].data; draw(); } else again();
        });
      }, d.pending && tries++ < 6 ? 4000 : 30000);
    }
    function act(b, action, data) {
      var err = document.getElementById("wErr"); err.textContent = ""; b.disabled = true;
      api("POST", "/circle/api/g/" + id + "/" + action, data, id).then(function (r) {
        if (!still()) return;
        b.disabled = false;
        if (!r.ok) { err.textContent = r.data.error || "Something went wrong. Try again."; return; }
        d = r.data; tries = 0; draw();
      });
    }
    function on(x, fn) { var b = document.getElementById(x); if (b) b.onclick = function () { fn(b); }; }
    function draw() {
      var m = s.members.filter(function (x) { return x.id === who; })[0] || s.members.filter(function (x) { return x.id === s.me; })[0];
      var mine = m.id === s.me, paused = s.pass && s.pass.paused;
      var name = function (x) { var y = s.members.filter(function (z) { return z.id === x; })[0]; return x === s.me ? "You" : y ? y.name : ""; };
      var names = function (l) { return esc((l || []).map(name).filter(Boolean).join(", ")) || "–"; };
      setPageSky(m.weather ? m.weather.sky : null);
      if (mine && see === "today") { go("/c/" + id); return; }
      var body = see === "today" ? today() : see === "local" ? local() : see === "puzzle" ? puzzle() : never();
      app.innerHTML = '<header class="top"><a class="back" href="/c/' + id + '" data-nav>‹ Back to mine</a></header>' + people(s, m.id, see) +
        '<h1>' + (mine ? "Your world" : esc(m.name) + "’s world") + '</h1><p class="sub">' + esc(m.location) + ' · ' + esc(localTime(m.tz)) + (m.weather ? ' · ' + wxIcon(m.weather) + ' ' + Math.round(m.weather.temp) + '°' + esc(m.weather.unit) : '') + '</p>' +
        placeButtons(m.id, see) + '<div id="wBody">' + body + '</div><div class="err" id="wErr" role="alert"></div>' + legalLinks(id);
      navLinks(); wirePlaces(id); wire(); again();

      function card(x) { return '<div class="card" style="margin-top:14px">' + x + '</div>'; }
      function today() {
        if (m.blocked) return card("You blocked this person.");
        var a = (s.answers || []).filter(function (x) { return x.mid === m.id; })[0];
        return card('<div class="muted">' + (paused ? "Last question" : "Today’s question") + '</div><div class="q">' + esc(s.question) + '</div>' +
          (a ? '<div class="ans"><div class="who">' + esc(m.name) + '</div><div class="txt" dir="auto">' + esc(a.tr || a.text) + '</div></div>'
            : m.answered && s.myAnswer == null && !paused ? '<p>' + esc(m.name) + ' has answered. Answer too, to see what they said.</p><a class="btn" href="/c/' + id + '" data-nav>Write my answer</a>'
            : '<p>' + esc(m.name) + ' hasn’t answered yet today.</p>'));
      }
      function local() {
        if (m.blocked) return card("You blocked this person.");
        var near = d.members.filter(function (x) { return x.id === m.id; })[0] || { music: [], movies: [] }, out = "";
        if (m.photoAt) out += card('<div class="muted">' + (mine ? "What you shared" : "Shared by " + esc(m.name)) + '</div><div id="shot" class="shot"></div>' + (m.photoCaption ? '<p>' + esc(m.photoCaptionTr || m.photoCaption) + '</p>' : ''));
        if (m.link && safeUrl(m.link.url)) out += card('<div class="muted">' + (mine ? "Your link" : "A link from " + esc(m.name)) + '</div>' + linkTo(m.link.url, esc(m.link.url)) + (m.link.note ? '<p>' + esc(m.linkNoteTr || m.link.note) + '</p>' : ''));
        if (near.story) out += card('<div class="muted">A story from nearby</div><p><b>' + esc(near.story.headline) + '</b></p>' + linkTo(near.story.url, 'Read it at ' + esc(near.story.source) + ' ↗'));
        var chart = function (label, list) { return list.length ? card('<div class="muted">' + label + '</div>' + list.slice(0, 5).map(function (x) { return '<div class="hit">' + (safeUrl(x.artworkUrl) ? '<img src="' + safeUrl(x.artworkUrl) + '" alt="" width="48" height="48">' : '') + '<div>' + linkTo(x.url, '<b>' + x.rank + '. ' + esc(x.title) + '</b>') + (x.artist ? '<div class="muted">' + esc(x.artist) + '</div>' : '') + '</div></div>'; }).join("")) : ""; };
        out += chart("Popular music", near.music) + chart("Popular movies", near.movies);
        return out || card(d.pending ? "Finding what’s nearby…" : "Nothing from nearby right now. Try again later.");
      }
      function puzzle() {
        var c = d.current, l = d.loader;
        if (!c) {
          if (paused) return card("Sharing starts again when the group is back on.");
          if (l && l.mine) return card('<div class="q">It’s your turn to load the picture</div><p>Pick a picture and ask something about it, like “Where was this?” The others guess the answer.</p><input type="file" id="pzFile" accept="image/*" hidden><button class="btn" id="pzPick">Choose a picture</button><div id="pzForm"></div>');
          return card('<div class="q">' + (!l ? "The puzzle starts when someone joins." : l.mid ? esc(name(l.mid)) + " is choosing the picture" : "Someone is choosing the picture") + '</div>' + (l ? '<p class="muted">Each round Vicini picks who loads the picture, never the same person twice in a row.</p>' : ''));
        }
        if (c.hidden) return card("This picture is from someone you blocked. The next one comes when it’s finished.");
        return card('<div class="muted">' + (c.mine ? "Your picture" : "From " + esc(name(c.by))) + ' · Pieces: ' + c.unlocked + ' of ' + d.total + '</div><div class="shot square" id="pz">' + (c.revealed ? "" : jigsaw(c.unlocked)) + '</div><div class="q" style="margin-top:12px">' + esc(c.questionTr || c.question) + '</div>' +
          (c.revealed ? '<p><b>' + (c.solvedBy ? esc(name(c.solvedBy)) + " got it!" : "The picture is complete.") + '</b><br>The answer: ' + esc(c.answerTr || c.answer || "") + '</p>' + (paused ? '' : '<button class="btn" id="pzNext">Next round</button>')
            : c.mine ? '<p class="muted">You loaded this one, so the others guess. The answer: ' + esc(c.answer || "") + '</p>'
            : paused ? '' : c.canGuess ? '<label for="pzGuess">Your guess, one a day</label><input type="text" id="pzGuess" maxlength="120" autocomplete="off"><div style="margin-top:10px"><button class="btn" id="pzGo">Guess</button></div>'
            : '<p class="muted">You guessed today. Try again tomorrow, when there may be more pieces to see.</p>') +
          (c.guesses.length ? '<h2>Guesses</h2>' + c.guesses.slice().reverse().map(function (x) { return '<div><b>' + esc(name(x.mid)) + '</b> ' + esc(x.text) + (x.correct ? " ✓" : "") + '</div>'; }).join("") : ''));
      }
      function never() {
        var score = d.scores.filter(function (x) { return x.mid === m.id && x.of > 0; })[0], t = d.tally || { have: [], never: [] };
        return (mine || m.blocked ? '' : card('<b>' + (!d.mine ? "Answer first, to see what " + esc(m.name) + " picked." : t.have.indexOf(m.id) >= 0 ? esc(m.name) + " has done it." : t.never.indexOf(m.id) >= 0 ? esc(m.name) + " never has." : esc(m.name) + " hasn’t answered this one yet.") + '</b>' + (score ? '<div class="muted">“I have” so far: ' + score.have + ' of ' + score.of + '</div>' : ''))) +
          card('<div class="q">' + esc(d.text) + '</div>' + (d.mine ? '<div class="split"><div class="ans"><div class="who">I have · ' + t.have.length + '</div>' + names(t.have) + '</div><div class="ans"><div class="who">Never · ' + t.never.length + '</div>' + names(t.never) + '</div></div>' +
            (d.waitingFor && d.waitingFor.length ? '<p class="muted">Waiting for ' + names(d.waitingFor) + '.</p>' : '') + (paused ? '' : d.canNext ? '<button class="btn" id="nvNext" style="margin-top:12px">Next one</button>' : '<p class="muted">The next one opens when everyone has answered, or tomorrow.</p>')
            : paused ? '<p class="muted">The game starts again when the group is back on.</p>' : '<div class="split"><button class="btn" id="nvHave">I have</button><button class="btn ghost" id="nvNever">Never</button></div><p class="muted">' + d.answered + ' of ' + d.count + ' answered. Answer to see theirs.</p>'));
      }
      function wire() {
        on("nvHave", function (b) { act(b, "nhie-vote", { round: d.round, choice: "have" }); });
        on("nvNever", function (b) { act(b, "nhie-vote", { round: d.round, choice: "never" }); });
        on("nvNext", function (b) { act(b, "nhie-next", { round: d.round }); });
        on("pzNext", function (b) { act(b, "puzzle-next", { id: d.current.id }); });
        on("pzGo", function (b) { var g = val("pzGuess"); if (g) act(b, "puzzle-guess", { id: d.current.id, text: g }); else document.getElementById("pzGuess").focus(); });
        var gi = document.getElementById("pzGuess"); if (gi) gi.onkeydown = function (e) { if (e.key === "Enter" && !e.isComposing) document.getElementById("pzGo").click(); };
        var pz = document.getElementById("pz");
        if (pz) media(id, "puzzle-image?id=" + d.current.id, function (u) { if (u) pz.insertAdjacentHTML("afterbegin", '<img src="' + u + '" alt="Puzzle picture">'); });
        var shot = document.getElementById("shot"), q = "?who=" + m.id + "&v=" + encodeURIComponent(m.photoAt || "");
        if (shot && m.photoKind === "video") media(id, "video" + q + "-" + (m.videoV || 0), function (u) { if (u) shot.innerHTML = '<video src="' + u + '" controls playsinline></video>'; });
        else if (shot) media(id, "photo" + q, function (u) { if (u) shot.innerHTML = '<img src="' + u + '" alt="' + (mine ? "Your photo" : "A photo from " + esc(m.name)) + '">'; });
        var file = document.getElementById("pzFile");
        on("pzPick", function () { file.click(); });
        if (file) file.onchange = function () {
          var f = file.files[0], err = document.getElementById("wErr"); err.textContent = ""; if (!f) return;
          var im = new Image(), src = URL.createObjectURL(f);
          im.onerror = function () { URL.revokeObjectURL(src); err.textContent = "That one couldn’t be opened. Try a different one."; };
          im.onload = function () {
            var k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), cv = document.createElement("canvas");
            cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k);
            var g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(src);
            var data = cv.toDataURL("image/jpeg", 0.8);
            document.getElementById("pzPick").textContent = "Choose another";
            document.getElementById("pzForm").innerHTML = '<div class="shot square" id="pzShot"><img src="' + data + '" alt="Your picture"></div><label for="pzQ">Question</label><input type="text" id="pzQ" maxlength="200" placeholder="Where was this?" autocomplete="off"><label for="pzA">Answer</label><input type="text" id="pzA" maxlength="200" autocomplete="off"><div style="margin-top:12px"><button class="btn" id="pzAdd">Start the puzzle</button></div>';
            on("pzAdd", function (b) { if (!missing([["pzQ", "The picture needs a question and its answer."], ["pzA", "The picture needs a question and its answer."]], err)) act(b, "puzzle-add", { picture: { dataUrl: data, question: val("pzQ"), answer: val("pzA") } }); });
          };
          im.src = src;
        };
      }
    }
  }

  function groupView(id, isNew) {
    if (!store.groups[id]) {
      app.innerHTML = '<header class="top"><a class="back" href="/vicini" data-nav>‹ Vicini</a></header><h1>You’re not in this group here</h1><p class="sub">Open the invite link you were sent on this phone or browser to join.</p>';
      return navLinks();
    }
    api("GET", "/circle/api/g/" + id + "/state", null, id).then(function (r) {
      if (location.pathname !== "/c/" + id || location.search.indexOf("see=") >= 0) return; // opened something else meanwhile
      if (!r.ok) {
        if (r.data && r.data.gone) forget(id);
        app.innerHTML = '<header class="top"><a class="back" href="/vicini" data-nav>‹ Vicini</a></header><h1>' + (r.status === 403 ? "You’re no longer in this group" : "Couldn’t open the group") + '</h1><p class="sub">' + esc(r.data.error || "") + '</p>';
        return navLinks();
      }
      renderGroup(id, r.data, isNew);
    });
  }

  function legalLinks(id) {
    return '<p style="margin:24px 0 0"><a class="btn ghost" href="/vicini/faq">How Vicini works (FAQ)</a></p><p class="muted" style="margin-top:14px">' + (id ? '<a style="color:inherit" href="mailto:support@nearune.ai?subject=' + encodeURIComponent("Vicini: report a concern (group " + id + ")") + '">Report a concern</a> · <a style="color:inherit" href="https://weatherkit.apple.com/legal-attribution.html">Weather: Apple Weather</a> · ' : '') +
      '<a style="color:inherit" href="/vicini/support">Support</a> · <a style="color:inherit" href="/vicini/privacy">Privacy</a> · <a style="color:inherit" href="/vicini/terms">Terms</a></p>';
  }

  var lastCard = {};
  // ---- group pass (rules in src/circle-billing.ts) ----
  var seenSpin = {};
  function passDay(iso) { return new Intl.DateTimeFormat(undefined, { month: "long", day: "numeric" }).format(new Date(iso)); }
  function passBlock(s) {
    var p = s.pass;
    if (!p) return "";
    if (!p.paused) {
      return '<p class="muted">' + (p.trial ? "Free until " + passDay(p.until) + ". Nobody is asked to pay before then. After that, it’s $4.99 a month for the whole group, paid by one of you."
        : "Paid until " + passDay(p.until) + (p.lastPaid ? ", thanks to " + esc(p.lastPaid.name) : "") + ".") + '</p>';
    }
    var people = p.among.map(function (mid) { return s.members.filter(function (m) { return m.id === mid; })[0]; }).filter(Boolean);
    var discs = people.map(function (m, i) {
      var a = (i * 360 / people.length - 90) * Math.PI / 180;
      var sky = m.weather && m.weather.sky ? "background:" + skyCss(m.weather.sky) + ";" : "";
      return '<div class="disc" data-mid="' + esc(m.id) + '" style="' + esc(sky) + 'left:' + (94 + 94 * Math.cos(a)).toFixed(1) + 'px;top:' + (94 + 94 * Math.sin(a)).toFixed(1) + 'px"><span>' + esc(m.name) + '</span></div>';
    }).join("");
    return '<div class="card paused"><div class="q">' + esc(s.name) + ' is paused</div><p class="sub">' + (p.trial ? "Your 30 free days are over. " : "This month’s pass has ended. ") +
      'One of you pays $4.99 for the whole group for a month. Nothing renews by itself.</p>' +
      '<div class="wheelbox"><div class="ptr"></div><div class="wheel" id="wheel">' + discs + '</div></div>' +
      '<div class="center" id="passMsg" aria-live="polite"></div><div class="err center" id="passErr"></div></div>';
  }
  function wirePass(id, s) {
    var p = s.pass, wheel = document.getElementById("wheel"), msg = document.getElementById("passMsg");
    if (!wheel) return;
    if (!p.spin) {
      seenSpin[id] = seenSpin[id] || "none";
      var many = p.among.length > 1;
      msg.innerHTML = '<p class="muted">' + (many ? "Where the sky stops pays this month. Whoever pays sits out until everyone has had a turn." : "There’s only one person whose turn it can be this month.") + '</p>' +
        '<button class="btn wide" id="spinBtn">' + (many ? "Spin the sky" : "See whose turn it is") + '</button>';
      document.getElementById("spinBtn").onclick = function () {
        var btn = this; btn.disabled = true;
        api("POST", "/circle/api/g/" + id + "/spin", {}, id).then(function (r) {
          if (r.ok) return renderGroup(id, r.data);
          btn.disabled = false; document.getElementById("passErr").textContent = r.data.error || "Couldn’t spin.";
        });
      };
      return;
    }
    var at = Math.max(0, p.among.indexOf(p.spin.mid)), stop = -(at * 360 / p.among.length);
    function done() {
      wheel.className = "wheel";
      wheel.style.setProperty("--turn", stop + "deg");
      Array.prototype.forEach.call(wheel.children, function (d) { if (d.getAttribute("data-mid") === p.spin.mid) d.className = "disc on"; });
      var mine = p.spin.mid === s.me, who = esc(p.spin.name);
      msg.innerHTML = '<div class="q">' + (mine ? "It’s your turn this month" : who + " has this month") + '</div>' +
        (p.spin.carried ? '<p class="muted">Carried over from last month, so no spin this time.</p>' : '') +
        '<p class="muted">' + (p.canPay ? (mine ? "Open this group in the Vicini app on your phone to pay." : "Anyone can step in now from the Vicini app. " + who + " will have next month instead.")
          : "If it isn’t paid by " + passDay(p.spin.backupAt) + ", anyone can pay and " + who + " has next month instead.") + '</p>';
    }
    // Turn the wheel only for a result that arrives while the page is open.
    var fresh = seenSpin[id] === "none" && !p.spin.carried && p.among.length > 1;
    seenSpin[id] = p.spin.at;
    if (!fresh || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) return done();
    msg.textContent = "Spinning…";
    wheel.getBoundingClientRect();
    wheel.className = "wheel go";
    wheel.style.setProperty("--turn", (stop - 1800) + "deg");
    setTimeout(done, 4300);
  }

  // ---- Friend Group Trivia (FGT), the surprise game in Thruple groups (rules in src/circle-game.ts) ----
  var gameUi = {};
  function gameBlock(s) { return s.game && !(s.pass && s.pass.paused) ? '<div class="card" id="gameCard" style="margin-top:16px"></div>' : ""; }
  function wireGame(id, s) {
    var box = document.getElementById("gameCard"), g = s.game;
    if (!box) return;
    function nameOf(mid) { var m = s.members.filter(function (x) { return x.id === mid; })[0]; return m ? m.name : ""; }
    function seen(k) { try { return localStorage.getItem("vicini" + k + ":" + id); } catch (e) { return null; } }
    function mark(k, v) { try { localStorage.setItem("vicini" + k + ":" + id, v); } catch (e) {} }
    if (!g.open) {
      box.innerHTML = '<button class="curtain" aria-label="A closed curtain">?</button><p class="muted center" id="gHint">A simple game of trivia to keep you thinking the same.</p>';
      var left = s.members.filter(function (m) { return !m.answered; }).map(function (m) { return m.id === s.me ? "You" : esc(m.name); }), full = s.members.length === 3;
      if (full && left.length) box.insertAdjacentHTML("beforeend", '<p class="center" style="margin:10px 0 0"><b>It opens when all three of you have answered today’s question.</b></p><p class="muted center" style="margin:4px 0 0">Still to answer: ' + left.join(", ") + '</p>');
      box.querySelector(".curtain").onclick = function () { document.getElementById("gHint").textContent = full ? "Not yet." : "Not yet. It needs all three of you."; };
      return;
    }
    if (!seen("Curtain")) {
      box.innerHTML = '<button class="curtain" aria-label="Open the curtain">!</button><div style="margin-top:12px"><button class="btn wide">Open the curtain</button></div>';
      Array.prototype.forEach.call(box.querySelectorAll("button"), function (b) { b.onclick = function () { mark("Curtain", "1"); wireGame(id, s); }; });
      return;
    }
    var ui = gameUi[id]; if (!ui || ui.n !== g.round) ui = gameUi[id] = { n: g.round, picks: [], step: seen("Reveal") === String(g.round) ? 5 : 0 };
    var isStar = g.star === s.me, star = esc(nameOf(g.star));
    var head = '<h2 style="margin-top:0">Friend Group Trivia</h2><p class="muted">Round ' + g.part + ' of 3 · ' + (isStar ? "You’re in the spotlight" : star + " is in the spotlight") + ' · <a style="color:inherit" href="/vicini/faq#fgt">How to play</a></p>';
    function send(b, btn) {
      if (btn) btn.disabled = true;
      api("POST", "/circle/api/g/" + id + "/game", b, id).then(function (r) {
        if (r.ok) return renderGroup(id, r.data);
        if (btn) btn.disabled = false;
        ui.err = r.data.error || "That didn’t work. Try again."; draw();
      });
    }
    function draw() {
      if (g.reveal) {
        if (ui.step < 5) {
          var q = g.questions[ui.step], t = g.reveal.picks[g.star][ui.step];
          box.innerHTML = head + '<div class="q">' + esc((isStar ? q.you : q.them.replace("{star}", nameOf(g.star)))) + '</div><div class="gchoice truth">' + star + ": " + esc(q.choices[t]) + '</div>' +
            s.members.filter(function (m) { return m.id !== g.star; }).map(function (m) { var p = g.reveal.picks[m.id][ui.step]; return '<div class="gchoice">' + (p === t ? "✓ " : "✗ ") + esc(m.name) + ": " + esc(q.choices[p]) + '</div>'; }).join("") +
            '<div style="margin-top:14px"><button class="btn wide" id="gNext">' + (ui.step < 4 ? "Next answer" : "See the score") + '</button></div>';
          document.getElementById("gNext").onclick = function () { ui.step++; if (ui.step === 5) mark("Reveal", String(g.round)); draw(); };
          return;
        }
        box.innerHTML = head + (g.winners ? '<div class="q">🏆 ' + g.winners.map(function (w) { return esc(nameOf(w)); }).join(" and ") + (g.winners.length > 1 ? " know" : " knows") + ' you all best!</div>' : "") +
          s.members.map(function (m) { var p = g.reveal.points[m.id]; return '<div class="gchoice">' + esc(m.name) + ' · ' + (g.totals[m.id] || 0) + (p == null ? " · spotlight" : " (+" + p + ")") + '</div>'; }).join("") +
          '<div style="margin-top:14px"><button class="btn wide" id="gNext">' + (g.winners ? "Start a new show" : "Next round") + '</button></div><div class="err">' + esc(ui.err || "") + '</div>';
        document.getElementById("gNext").onclick = function () { send({ next: true, round: g.round }, this); };
        return;
      }
      if (g.mine) {
        var wait = s.members.filter(function (m) { return g.played.indexOf(m.id) < 0; }).map(function (m) { return esc(m.name); });
        box.innerHTML = head + '<p class="sub">You’re in. Waiting for ' + wait.join(" and ") + '.</p>';
        return;
      }
      var i = ui.picks.length;
      if (i === 5) {
        box.innerHTML = head + '<p class="sub">All five picked. Once you lock them in, they can’t be changed.</p><button class="btn wide" id="gSend">Lock in my answers</button><div style="margin-top:8px"><button class="btn ghost wide" id="gRedo">Start over</button></div><div class="err">' + esc(ui.err || "") + '</div>';
        document.getElementById("gSend").onclick = function () { send({ round: g.round, picks: ui.picks }, this); };
        document.getElementById("gRedo").onclick = function () { ui.picks = []; draw(); };
        return;
      }
      var qq = g.questions[i];
      box.innerHTML = head + '<p class="muted">Question ' + (i + 1) + ' of 5 · ' + (isStar ? "Tell the truth. They’re guessing." : "What would " + star + " say?") + '</p><div class="q">' + esc(isStar ? qq.you : qq.them.replace("{star}", nameOf(g.star))) + '</div>' +
        qq.choices.map(function (c, k) { return '<button class="gchoice" data-k="' + k + '">' + esc(c) + '</button>'; }).join("");
      Array.prototype.forEach.call(box.querySelectorAll(".gchoice"), function (b) { b.onclick = function () { ui.picks.push(Number(b.getAttribute("data-k"))); draw(); }; });
    }
    draw();
  }

  function renderGroup(id, s, isNew) {
    var paused = !!(s.pass && s.pass.paused);
    var local = store.groups[id];
    if (local && (local.name !== s.name || local.groupType !== s.groupType)) { local.name = s.name; local.groupType = s.groupType; saveStore(store); }
    var waiting = s.members.filter(function (m) { return !m.answered; }).map(function (m) { return m.id === s.me ? "you" : m.name; });
    var qBlock;
    if (s.myAnswer == null && paused) {
      qBlock = '<p class="muted">You didn’t answer this one. New questions start again when the group is back on.</p>';
    } else if (s.myAnswer == null) {
      qBlock = '<textarea id="ansIn" maxlength="1000" placeholder="Your answer…"></textarea>' +
        '<div class="row" style="margin-top:10px;justify-content:space-between"><span class="muted">' + s.answeredCount + ' of ' + s.count + ' answered. Answer to see theirs.</span><button class="btn" id="ansBtn">Answer</button></div><div class="err" id="ansErr"></div>';
    } else {
      qBlock = '<div class="answers">' + s.answers.map(function (a) {
        return '<div class="ans"><div class="who">' + esc(a.mid === s.me ? "You" : a.name) + '</div><div class="txt" dir="auto">' + esc(a.tr || a.text) + '</div>' + (a.tr ? '<button class="orig" data-o="' + esc(a.text) + '" data-t="' + esc(a.tr) + '">Show original</button>' : '') + '</div>';
      }).join("") + '</div>' +
        '<p class="muted" style="margin:10px 0 0">' + (paused ? "New questions start again when the group is back on." : waiting.length ? "Waiting for " + esc(waiting.join(", ")) + "." : "Everyone answered today. ✨") + '</p>';
    }
    // The others first, your own card last (Mark, Dec 14).
    var circle = s.members.filter(function (m) { return m.id !== s.me; }).concat(s.members.filter(function (m) { return m.id === s.me; }));
    var cards = circle.map(function (m) {
      var w = m.weather;
      var isMe = m.id === s.me;
      var bg = w && w.sky ? ' style="background:' + esc(skyCss(w.sky)) + '"' : '';
      return '<div class="card mcard"' + bg + '>' +
        '<div class="nm">' + esc(m.name) + (isMe ? ' <span class="pill">You</span>' : '') + (m.isCreator ? ' <span class="pill">Started it</span>' : '') + '</div>' +
        '<div class="city">' + esc(m.location) + '</div>' +
        '<div class="big"><span class="time">' + esc(localTime(m.tz)) + '</span><span class="wx">' + (w ? wxIcon(w) + " " + Math.round(w.temp) + "°" + esc(w.unit) : "") + '</span></div>' +
        '<div class="foot"><span class="pill' + (m.answered && !paused ? " ok" : "") + '">' + (paused ? "Paused" : m.answered ? "Answered today" : "Not answered yet today") + '</span>' +
        (s.isCreator && !isMe ? '<button class="btn danger" data-remove="' + esc(m.id) + '" data-name="' + esc(m.name) + '" style="padding:6px 12px;font-size:13px">Remove</button>' : '') +
        '</div>' + placeButtons(m.id) + '</div>';
    }).join("");
    var mine = s.members.filter(function (m) { return m.id === s.me; })[0];
    setPageSky(mine && mine.weather ? mine.weather.sky : null);
    var spots = s.max - s.count;
    var inviteBlock = s.invite
      ? '<div class="invite">' + logo() + '<div class="callout" style="margin-top:10px"><b>' + spots + ' spot' + (spots === 1 ? "" : "s") + ' left.</b> Anyone with this link can join until the group is full.</div>' +
        '<div class="row"><button class="btn add" id="addBtn">+ Add someone</button><button class="btn ghost" id="copyBtn">Copy link</button></div>' +
        '<div class="linkbox" id="linkBox">' + esc(s.invite) + '</div>' +
        '<div class="row" style="margin-top:0;justify-content:space-between"><span class="muted" id="copyMsg"></span>' +
        (s.isCreator ? '<button class="btn ghost" id="newLinkBtn" title="Only you can see this, because you started the group. It makes a new invite link, and the old one stops working." aria-label="New link. Only you can see this, because you started the group. It makes a new invite link, and the old one stops working." style="padding:6px 12px;font-size:13px">New link</button>' : '') + '</div><div id="newLinkConfirm"></div></div>'
      : '<p class="muted">The group is full (' + s.max + ' of ' + s.max + ').</p>';

    app.innerHTML =
      '<header class="top"><a class="back" href="/vicini" data-nav>‹ Vicini</a></header>' + people(s, s.me, "today") +
      '<h1>' + esc(s.name) + '</h1><p class="sub">' + esc(TYPE_LABEL[s.groupType] || "Group") + ' · ' + s.count + ' of ' + s.max + '</p>' +
      passBlock(s) +
      inviteBlock +
      '<h2>' + (paused ? 'Last question' : 'Today’s question') + '</h2><div class="card"><div class="q">' + esc(s.question) + '</div>' + qBlock + '</div>' +
      '<h2>Your circle</h2>' + (circle.length > 1 ? '<p class="muted" style="margin:0 0 10px">Tap a name at the top to open that person’s world.</p>' : '') +
      '<div class="carousel" id="car" tabindex="0" role="group" aria-label="Group members. Use the left and right arrow keys.">' + cards + '</div>' +
      (s.members.length > 1 ? '<div class="dots" id="dots">' + circle.map(function (m, i) { return '<i' + (i === 0 ? ' class="on"' : '') + '></i>'; }).join("") + '</div>' : '') +
      '<div id="removeConfirm"></div>' +
      gameBlock(s) +
      langPicker(s) + '<h2>Group</h2><button class="btn danger" id="leaveBtn">Leave group</button><div id="leaveConfirm"></div>' + legalLinks(id);

    wirePass(id, s);
    wireGame(id, s);
    wirePlaces(id);
    Array.prototype.forEach.call(app.querySelectorAll(".orig"), function (b) { b.onclick = function () { var on = b.textContent === "Show original"; b.parentNode.querySelector(".txt").textContent = b.getAttribute(on ? "data-o" : "data-t"); b.textContent = on ? "Show translation" : "Show original"; }; });
    document.getElementById("langSel").onchange = function () { api("POST", "/circle/api/g/" + id + "/lang", { lang: this.value }, id).then(function (r) { if (r.ok) renderGroup(id, r.data); }); };
    var ansBtn = document.getElementById("ansBtn");
    if (ansBtn) ansBtn.onclick = function () {
      var t = val("ansIn");
      var err = document.getElementById("ansErr");
      if (!t) { err.textContent = "Write your answer first."; return; }
      ansBtn.disabled = true;
      api("POST", "/circle/api/g/" + id + "/answer", { text: t }, id).then(function (r) {
        ansBtn.disabled = false;
        if (!r.ok) { err.textContent = r.data.error || "Couldn’t save your answer."; if (r.status === 402) groupView(id); return; }
        renderGroup(id, r.data);
      });
    };
    var copyBtn = document.getElementById("copyBtn");
    if (copyBtn) copyBtn.onclick = function () {
      var msg = document.getElementById("copyMsg");
      try {
        navigator.clipboard.writeText(s.invite).then(function () { msg.textContent = "Link copied."; }, function () { selectLink(); msg.textContent = "Select the link below and copy it."; });
      } catch (e) { selectLink(); msg.textContent = "Select the link below and copy it."; }
    };
    var addBtn = document.getElementById("addBtn");
    if (addBtn) addBtn.onclick = function () {
      // Phones open the share menu; where there isn't one, copy the link.
      if (navigator.share) {
        try { navigator.share({ title: s.name, text: "Join " + s.name + " on Vicini: one question a day for our group.", url: s.invite }).catch(function () {}); return; } catch (e) {}
      }
      copyBtn.onclick();
    };
    var newLinkBtn = document.getElementById("newLinkBtn");
    // Hovering shows the note (title); phones can't hover, so a tap shows
    // the same note with a confirm step before the link is replaced.
    if (newLinkBtn) newLinkBtn.onclick = function () {
      var box = document.getElementById("newLinkConfirm");
      box.innerHTML = '<div class="confirm"><div>Only you can see this, because you started the group. It makes a new invite link, and the old one stops working.</div><div class="row" style="margin-top:10px"><button class="btn danger" id="nlYes">Make new link</button><button class="btn ghost" id="nlNo">Cancel</button></div></div>';
      document.getElementById("nlNo").onclick = function () { box.innerHTML = ""; };
      document.getElementById("nlYes").onclick = function () {
        this.disabled = true;
        api("POST", "/circle/api/g/" + id + "/newlink", {}, id).then(function (r) {
          if (r.ok) { renderGroup(id, r.data, isNew); document.getElementById("copyMsg").textContent = "New link made. The old one no longer works."; }
          else box.innerHTML = '<div class="err">' + esc(r.data.error || "Couldn\u2019t make a new link.") + '</div>';
        });
      };
    };
    Array.prototype.forEach.call(app.querySelectorAll("[data-remove]"), function (b) {
      b.onclick = function () {
        var box = document.getElementById("removeConfirm");
        box.innerHTML = '<div class="confirm"><div>Remove ' + esc(b.getAttribute("data-name")) + ' from the group?</div><div class="row" style="margin-top:10px"><button class="btn danger" id="rmYes">Remove</button><button class="btn ghost" id="rmNo">Cancel</button></div></div>';
        box.scrollIntoView({ block: "nearest" });
        document.getElementById("rmNo").onclick = function () { box.innerHTML = ""; };
        document.getElementById("rmYes").onclick = function () {
          api("POST", "/circle/api/g/" + id + "/remove", { mid: b.getAttribute("data-remove") }, id).then(function (r) { if (r.ok) renderGroup(id, r.data); else box.innerHTML = '<div class="err">' + esc(r.data.error || "Couldn’t remove.") + '</div>'; });
        };
      };
    });
    document.getElementById("leaveBtn").onclick = function () {
      var box = document.getElementById("leaveConfirm");
      box.innerHTML = '<div class="confirm"><div>Leave ' + esc(s.name) + '? Your name, city and answers are deleted from the group. You’ll need a new invite to come back.</div><div class="row" style="margin-top:10px"><button class="btn danger" id="lvYes">Leave</button><button class="btn ghost" id="lvNo">Cancel</button></div></div>';
      document.getElementById("lvNo").onclick = function () { box.innerHTML = ""; };
      document.getElementById("lvYes").onclick = function () {
        api("POST", "/circle/api/g/" + id + "/leave", {}, id).then(function (r) { if (r.ok) { forget(id); go("/vicini"); } });
      };
    };
    var car = document.getElementById("car"), dots = document.getElementById("dots");
    if (car && dots) {
      var at = 0, step = function () { return car.firstElementChild.getBoundingClientRect().width + 12; };
      // The last card can't reach the left edge, so the end of the row counts as the last one.
      var mark = function () {
        at = car.scrollLeft >= car.scrollWidth - car.clientWidth - 2 ? circle.length - 1 : Math.round(car.scrollLeft / step());
        Array.prototype.forEach.call(dots.children, function (d, j) { d.className = j === at ? "on" : ""; });
        lastCard[id] = circle[at].id;
      };
      var show = function (i, quick) { i = Math.max(0, Math.min(circle.length - 1, i)); car.scrollTo({ left: i * step(), behavior: quick ? "instant" : "smooth" }); };
      car.addEventListener("scroll", mark, { passive: true });
      car.onkeydown = function (e) {
        if (e.target !== car || (e.key !== "ArrowRight" && e.key !== "ArrowLeft")) return;
        e.preventDefault(); show(at + (e.key === "ArrowRight" ? 1 : -1));
      };
      // The page redraws every 30 seconds: stay on the same person.
      circle.forEach(function (m, i) { if (i && m.id === lastCard[id]) show(i, true); });
    }
    navLinks();
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(function () {
      var typing = document.activeElement && document.activeElement.tagName === "TEXTAREA" && document.activeElement.value;
      var confirming = document.querySelector(".confirm");
      if (location.pathname === "/c/" + id && !typing && !confirming) groupView(id, isNew);
    }, 30000);
  }
  function selectLink() {
    var el = document.getElementById("linkBox"); if (!el) return;
    try { var r = document.createRange(); r.selectNodeContents(el); var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r); } catch (e) {}
  }

  function navLinks() {
    Array.prototype.forEach.call(app.querySelectorAll("a[data-nav]"), function (a) {
      a.onclick = function (e) { e.preventDefault(); go(a.getAttribute("href")); };
    });
  }

  function route() {
    clearTimeout(refreshTimer);
    setPageSky(null);
    var p = location.pathname, q = new URLSearchParams(location.search);
    var m;
    if ((m = p.match(/^\/c\/([a-z0-9]{10})\/k\/([a-z0-9]{16})\/?$/))) return openView(m[1], m[2]);
    if ((m = p.match(/^\/c\/([a-z0-9]{10})\/j\/([a-z0-9]{16})\/?$/))) return joinView(m[1], m[2]);
    if ((m = p.match(/^\/c\/([a-z0-9]{10})\/?$/)) && /^(today|local|puzzle|never)$/.test(q.get("see") || "")) return worldView(m[1], q.get("see"), q.get("who"));
    if ((m = p.match(/^\/c\/([a-z0-9]{10})\/?$/))) return groupView(m[1], q.get("new") === "1");
    if (q.get("new") === "1") return createForm();
    return home();
  }
  route();
})();
</script>
</body>
</html>`;
}
