// Nearune — the page behind a shared invite link (/j/<room>/<token>).
// It is also what iMessage / WhatsApp read to build the link preview card
// (title, text and the app logo). A phone that already has the app opens the
// app instead of this page (universal links), and inside the app it forwards
// straight on to the invite.

const DEFAULT_APP_STORE_URL = "https://apps.apple.com/app/id6815887440";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Every visible line on the page and in the link preview card. The server
// translates these into the recipient's language (their browser's, or for
// chat-app preview cards the inviter's) and passes them in as "tr".
// "{0}" stands for the inviter's name.
export const INVITE_STRINGS = [
  "{0} wants to stay close with you",
  "Someone wants to stay close with you",
  "Today's question",
  "A question for you two",
  "Answer it, then see {0}'s answer.",
  "Answer it, then see their answer.",
  "One question a day, just for the two of you. Answer it, then see each other's answers.",
  "{0} invited you",
  "Someone invited you",
  "You",
  "{0} already answered. Join to see it.",
  "Accept invite",
  "Join right here, no download needed. You can get the app later.",
  "Prefer the app?",
  "Room code",
  "{0} sent you a question",
  "One question a day, just for you two",
  "No password, no phone number, and it's free. Your answers are shared only with {0}. Leave anytime.",
  "No password, no phone number, and it's free. Your answers are shared only with the person who invited you. Leave anytime.",
  "Privacy",
  "This invite from {0} has expired",
  "Invite links last 5 days. Tap below and we'll let {0} know, so they can send you a fresh one.",
  "Let {0} know",
  "Done! We let {0} know. Watch for a new link from them.",
  "{0} doesn't have notifications on, so send them a quick message asking for a new link.",
  "Or start your own room",
  "{0} answered this for you. Answer yours to see it.",
  "Answer it, and you'll see {0}'s answer once they answer too.",
  "Your answer",
  "Answer and join",
  "Only {0} will see it.",
  "Get the app and join",
  "Answer and get the app",
  "It opens right into {0}'s room, with your answer.",
  "It opens right into the room, with your answer.",
  "Or join in the browser",
  "Get the app to join",
  "Tap your store. After you install, Nearune opens right into {0}'s room.",
  "Tap your store. After you install, Nearune opens right into the room.",
  "Joining by invite gives you the full version of Nearune.",
].concat(STORE_TAP_LINES());
// The one-tap page behind the iPhone (/a/) and Android (/g/) store links.
function STORE_TAP_LINES(): string[] {
  return [
    "{0} invited you to Nearune",
    "Get the app, and it opens right into {0}'s room.",
    "Get Nearune",
    "This also copies your invite. If the app opens without {0}'s room, tap Paste your invite link.",
    "Join here in your browser instead",
  ];
}
// Plus the full-version line, which is already in INVITE_STRINGS above.
export const STORE_TAP_STRINGS = STORE_TAP_LINES().concat(["Joining by invite gives you the full version of Nearune."]);
type Tr = Record<string, string>;
function T(tr: Tr | undefined, en: string, who?: string): string {
  const out = (tr && tr[en]) || en;
  return who === undefined ? out : out.split("{0}").join(who);
}

export type InvitePreview = { question: string; qKey?: string; isToday: boolean; city: string; tz: string; answered: boolean };

// A small look inside the room they're invited to: both clocks, the
// question waiting for them, and whether the inviter already answered.
function previewBlock(p: InvitePreview, who: string, tr?: Tr): string {
  const city = esc((p.city || "").split(",")[0].trim() || who);
  const tz = esc(p.tz || "");
  return `
  <div class="peek">
    <div class="clocks">
      <div class="clock"><span class="lbl">${city}</span><b data-tz="${tz}">&nbsp;</b></div>
      <span class="plane" aria-hidden="true">&#x2708;&#xFE0E;</span>
      <div class="clock you"><span class="lbl">${esc(T(tr, "You"))}</span><b data-tz="">&nbsp;</b></div>
    </div>
    <div class="q">
      <span class="lbl">${esc(T(tr, p.isToday ? "Today's question" : "A question for you two"))}</span>
      <p>${esc((tr && tr[p.question]) || p.question)}</p>
      ${p.answered ? `<div class="ans locked">&#x1F512; ${esc(T(tr, "{0} answered this for you. Answer yours to see it.", who))}</div>` : `<div class="ans">${esc(who === "Someone" ? T(tr, "Answer it, then see their answer.") : T(tr, "Answer it, and you'll see {0}'s answer once they answer too.", who))}</div>`}
      <!-- Answer first (Mark, Dec 3): the friend answers right here; it's
           saved after they join, then both answers show. -->
      <label class="lbl my-lbl" for="myAns">${esc(T(tr, "Your answer"))}</label>
      <textarea id="myAns" rows="3" maxlength="2000" data-qkey="${esc(p.qKey || "")}"></textarea>
      <div class="my-note">&#x1F512; ${esc(T(tr, "Only {0} will see it.", who))}</div>
    </div>
  </div>`;
}

// Expired invite (Mark, Nov 26/Dec 1): instead of a confusing screen, say
// what happened and give one button that tells the inviter, who then sends
// a fresh link. Same look as the invite page.
export function buildExpiredInvitePage(opts: { inviter: string; roomId: string; token: string; tr?: Tr; lang?: string }): string {
  const tr = opts.tr;
  const who = opts.inviter || "Someone";
  const css = buildInvitePage({ origin: "", inviter: "", roomId: "", dest: "/" }).match(/<style>[\s\S]*?<\/style>/)![0];
  const done = T(tr, "Done! We let {0} know. Watch for a new link from them.", who);
  const noPush = T(tr, "{0} doesn't have notifications on, so send them a quick message asking for a new link.", who);
  return `<!doctype html>
<html lang="${esc(opts.lang || "en")}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(T(tr, "This invite from {0} has expired", who))}</title>
<meta name="robots" content="noindex">
<link rel="icon" type="image/png" href="/favicon.png">
<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@500;700;800&display=swap" rel="stylesheet">
${css}
</head>
<body>
<main class="card">
  <div class="brand"><img src="/apple-touch-icon.png" alt="">Nearune</div>
  <h1 class="who">${esc(T(tr, "This invite from {0} has expired", who))}</h1>
  <p class="sub">${esc(T(tr, "Invite links last 5 days. Tap below and we'll let {0} know, so they can send you a fresh one.", who))}</p>
  <button class="accept" id="tellBtn" type="button" style="border:0;cursor:pointer;font-family:inherit">${esc(T(tr, "Let {0} know", who))}</button>
  <p class="acc-note" id="tellNote" style="display:none"></p>
  <a class="web" href="/new">${esc(T(tr, "Or start your own room"))}</a>
  <div class="foot"><a href="/privacy">${esc(T(tr, "Privacy"))}</a></div>
</main>
<script>
(function () {
  var b = document.getElementById("tellBtn"), n = document.getElementById("tellNote");
  var DONE = ${JSON.stringify(done).replace(/</g, "\\u003c")}, NOPUSH = ${JSON.stringify(noPush).replace(/</g, "\\u003c")};
  b.addEventListener("click", function () {
    b.disabled = true; b.style.opacity = "0.6";
    fetch("/api/invite-expired-ping", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ room: ${JSON.stringify(opts.roomId).replace(/</g, "\\u003c")}, token: ${JSON.stringify(opts.token).replace(/</g, "\\u003c")} }) })
      .then(function (r) { return r.json(); })
      .then(function (d) { b.style.display = "none"; n.style.display = "block"; n.textContent = d && d.notified ? DONE : NOPUSH; })
      .catch(function () { b.disabled = false; b.style.opacity = "1"; });
  });
})();
</script>
</body>
</html>`;
}

export function buildInvitePage(opts: { origin: string; inviter: string; roomId: string; dest: string; preview?: InvitePreview | null; tr?: Tr; lang?: string; ogImage?: string }): string {
  const tr = opts.tr;
  const appStoreUrl = Bun.env.APP_STORE_URL || DEFAULT_APP_STORE_URL;
  // Plain name; every place it's used escapes it.
  const who = opts.inviter || "Someone";
  // Preview card wording reads as reaching out, not as a request to install
  // an app: who wants to stay close, and the question waiting for them.
  const title = esc(opts.inviter ? T(tr, "{0} wants to stay close with you", who) : T(tr, "Someone wants to stay close with you"));
  const qShown = opts.preview && opts.preview.question ? (tr && tr[opts.preview.question]) || opts.preview.question : "";
  const desc = esc(opts.preview && opts.preview.question
    ? T(tr, opts.preview.isToday ? "Today's question" : "A question for you two") + ": \u201c" + qShown + "\u201d " + (opts.inviter ? T(tr, "Answer it, then see {0}'s answer.", who) : T(tr, "Answer it, then see their answer."))
    : T(tr, "One question a day, just for the two of you. Answer it, then see each other's answers."));
  const dest = esc(opts.dest);
  return `<!doctype html>
<html lang="${esc(opts.lang || "en")}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}</title>
<meta name="description" content="${desc}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${desc}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Nearune">
<meta property="og:image" content="${esc(opts.ogImage || opts.origin + "/share-cards/invite-og.png")}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Nearune">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" href="/favicon.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@500;700;800&display=swap" rel="stylesheet">
<style>
:root{--rust:#A8522A;--cream:#FFF7EC;--ink:#1F1A17;--muted:#6F6054;--line:#E8D9C8;--card:#FFFFFF}
@media (prefers-color-scheme: dark){:root{--cream:#14171F;--ink:#F2EFE9;--muted:#A9AAB8;--line:#2B3040;--card:#1D2130;--rust:#E8B75A}}
*{box-sizing:border-box}
body{margin:0;background:var(--cream);color:var(--ink);font-family:'Manrope',system-ui,-apple-system,sans-serif;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:28px 18px}
.card{background:var(--card);border:1px solid var(--line);border-radius:28px;box-shadow:0 14px 40px rgba(60,35,20,.12);padding:24px 20px 22px;max-width:400px;width:100%;text-align:center}
.logo{width:64px;height:64px;border-radius:16px;display:block;margin:0 auto 10px;box-shadow:0 10px 26px rgba(60,35,20,.22)}
.name{font-size:1.7rem;font-weight:800;letter-spacing:-.02em;margin:0 0 4px}
.sub{color:var(--muted);font-size:1.02rem;margin:0 0 18px}
.get{font-size:.8rem;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);margin:0 0 10px}
.badges{display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap}
.badge,.badge2{display:inline-block;line-height:0}
.badge img,.badge2 img{height:48px;width:auto}
.web{display:inline-block;margin-top:20px;color:var(--muted);font-size:.9rem;text-decoration:underline}
.peek{background:var(--cream);border:1px solid var(--line);border-radius:22px;padding:14px;margin:0 0 24px;text-align:left}
.clocks{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px}
.clock{flex:1 1 0;min-width:0;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:8px 10px;text-align:center}
.clock.you{border-color:var(--rust)}
.clock b{display:block;font-size:1.15rem;font-weight:800;margin-top:2px}
.plane{color:var(--muted);font-size:.9rem}
.lbl{display:block;font-size:.68rem;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.q{background:var(--rust);color:#fff;border-radius:16px;padding:14px 16px}
.q .lbl{color:rgba(255,255,255,.8)}
.q p{margin:6px 0 0;font-size:1.08rem;font-weight:700;line-height:1.3}
.ans{margin-top:10px;font-size:.85rem;opacity:.9}
.accept{display:block;width:100%;background:var(--rust);color:#fff;text-decoration:none;font-weight:800;font-size:1.15rem;padding:16px;border-radius:999px;box-shadow:0 8px 20px rgba(168,82,42,.3)}
.acc-note{color:var(--muted);font-size:.85rem;margin:10px 0 0}
.badge img,.badge2 img{height:40px!important}
.badges.big{margin:4px 0 2px}
.badges.big .badge img,.badges.big .badge2 img{height:54px!important}
.brand{display:flex;align-items:center;justify-content:center;gap:8px;font-weight:800;color:var(--rust);font-size:1rem;margin:0 0 14px}
.brand img{width:28px;height:28px;border-radius:8px}
.who{font-size:1.6rem;font-weight:800;letter-spacing:-.02em;margin:0 0 6px;line-height:1.2}
.safe{background:var(--cream);border:1px solid var(--line);border-radius:14px;padding:10px 12px;color:var(--muted);font-size:.85rem;line-height:1.4;margin:14px 0 0;text-align:left}
.foot{margin-top:20px;padding-top:14px;border-top:1px solid var(--line);color:var(--muted);font-size:.8rem}
.ans.locked{font-weight:700}
.my-lbl{display:block;margin-top:14px;text-align:left}
#myAns{width:100%;box-sizing:border-box;margin-top:6px;padding:12px 14px;border:1px solid var(--line);border-radius:14px;background:#fff;color:var(--ink);font:inherit;font-size:1rem;resize:vertical}
.my-note{margin-top:6px;color:var(--muted);font-size:.8rem;text-align:left}
.q .my-note{color:rgba(255,255,255,.88)}
.foot a{color:var(--muted)}
.code{margin-top:22px;padding-top:18px;border-top:1px solid var(--line);color:var(--muted);font-size:.8rem}
.code b{display:block;color:var(--ink);font-size:1.15rem;margin-top:2px;word-break:break-all}
</style>
</head>
<body>
<main class="card">
  <!-- Trust (Mark, Nov 29): the friend comes first, Nearune second. A small
       brand line, then who invited them, today's question, and plain answers
       to "is this safe?" right under the button. No room code here. -->
  <div class="brand"><img src="/apple-touch-icon.png" alt="">Nearune</div>
  <h1 class="who">${esc(opts.inviter ? T(tr, "{0} invited you", who) : T(tr, "Someone invited you"))}</h1>
  <p class="sub">${esc(T(tr, "One question a day, just for the two of you. Answer it, then see each other's answers."))}</p>
  <p class="sub">${esc(T(tr, "Joining by invite gives you the full version of Nearune."))}</p>
  ${opts.preview ? previewBlock(opts.preview, who, tr) : ""}
  <!-- App first (Mark, Dec 8): the store badges ARE the invite. Tapping one
       holds this invite, so the app's first open goes straight into the room.
       Joining in the browser is the small link under them. -->
  <p class="get" id="getHead">${esc(T(tr, "Get the app to join"))}</p>
  <div class="badges big" id="badgeRow">
    <a class="badge" href="${esc(appStoreUrl)}" aria-label="Download Nearune on the App Store"><img src="/app-store-badge.png" alt="Download on the App Store"></a>
    <a class="badge2" href="https://play.google.com/store/apps/details?id=com.nearune.app&amp;referrer=${esc(encodeURIComponent("utm_source=invite&utm_content=" + (opts.dest.match(/^\/r\/([a-z0-9]+)\//) || ["", ""])[1]))}" aria-label="Get Nearune on Google Play"><img src="/google-play-badge.svg" alt="Get it on Google Play"></a>
  </div>
  <p class="acc-note" id="accNote">${esc(opts.inviter ? T(tr, "Tap your store. After you install, Nearune opens right into {0}'s room.", who) : T(tr, "Tap your store. After you install, Nearune opens right into the room."))}</p>
  <a class="web" id="acceptBtn" href="${dest}" data-web="1">${esc(T(tr, "Or join in the browser"))}</a>
  <p class="safe">&#x1F512; ${esc(opts.inviter ? T(tr, "No password, no phone number, and it's free. Your answers are shared only with {0}. Leave anytime.", who) : T(tr, "No password, no phone number, and it's free. Your answers are shared only with the person who invited you. Leave anytime."))}</p>
  <div class="foot"><a href="/privacy">${esc(T(tr, "Privacy"))}</a></div>
</main>
<script>
try { if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) location.replace(${JSON.stringify(opts.dest).replace(/</g, "\\u003c")}); } catch (e) {}
</script>
<script>
// Live clocks in the room peek: the inviter's time and the visitor's own.
(function () {
  function tick() {
    var els = document.querySelectorAll(".clock b");
    for (var i = 0; i < els.length; i++) {
      var tz = els[i].getAttribute("data-tz");
      try { els[i].textContent = new Intl.DateTimeFormat(undefined, tz ? { timeZone: tz, hour: "numeric", minute: "2-digit" } : { hour: "numeric", minute: "2-digit" }).format(new Date()); } catch (e) {}
    }
  }
  tick(); setInterval(tick, 30000);
})();
</script>
<script>
// Accept invite joins right here in the browser (it used to send people to the App Store first, a big ask for someone
// who just got a link). The store badges under it are for anyone who prefers the app; on this phone the matching one
// is shown first.
(function () {
  var ua = navigator.userAgent || "";
  if (/Android/i.test(ua)) { var b = document.querySelector(".badges"); var g = document.querySelector("a.badge2"); if (b && g) b.insertBefore(g, b.firstChild); }
})();
</script>
<script>var DEST = ${JSON.stringify(opts.dest).replace(/</g, "\\u003c")};</script>
<script>
// App first (Mark, Dec 8): on a phone the invite link goes straight on to the
// app (or its store); see below.
(function () {
  try {
    var ua = navigator.userAgent || "";
    var ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    var android = /Android/i.test(ua);
    if (!ios && !android) return;
    var acc = document.getElementById("acceptBtn");
    if (!acc) return;
    acc.textContent = ${JSON.stringify(T(tr, "Join here in your browser instead")).replace(/</g, "\\u003c")};
    var playBadge = document.querySelector("a.badge2"), appleBadge = document.querySelector("a.badge");
    // The link IS the app (Mark, Dec 8): a phone without Nearune goes straight
    // on to its app store. (A phone with the app never sees this page: the link
    // opens the app, and inside the app the script above forwards to the room.)
    // The server already held this invite for this network when the page was
    // asked for, so the app's first open goes right into the room. ?web=1, from
    // a store-less browser or the "join in the browser" fallback, stays here.
    var isApp = false;
    try { isApp = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); } catch (e) {}
    if (!isApp && !/[?&]web=1/.test(location.search)) {
      var storeUrl = ios ? (appleBadge && appleBadge.href) : (playBadge && playBadge.href);
      if (!storeUrl) return;
      // Android: ask Chrome to open the app if it's installed (this catches
      // links tapped inside Instagram, Slack and other apps, where app links
      // don't fire), and fall back to Google Play if it isn't.
      if (android) storeUrl = "intent://" + location.host + location.pathname + "#Intent;scheme=https;package=com.nearune.app;S.browser_fallback_url=" + encodeURIComponent(playBadge.href) + ";end";
      setTimeout(function () {
        try { fetch("/api/invite-event", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ room: ${JSON.stringify(opts.roomId || "").replace(/</g, "\\u003c")}, step: "store" }) }).catch(function () {}); } catch (e) {}
        location.replace(storeUrl);
      }, 400);
    }
  } catch (e) {}
})();
</script>
<script>
// Anonymous funnel: the invited partner opened the invite, and whether they
// went to the App Store. Random device ID only.
(function () {
  try {
    var d = localStorage.getItem("nearuneDevice");
    if (!d || !/^[A-Za-z0-9]{16,64}$/.test(d)) {
      var c = "abcdefghijklmnopqrstuvwxyz0123456789"; d = "";
      for (var i = 0; i < 24; i++) d += c.charAt(Math.floor(Math.random() * c.length));
      localStorage.setItem("nearuneDevice", d);
    }
    var send = function (step) {
      try { fetch("/api/journey", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ device: d, step: step, platform: "web" }) }).catch(function () {}); } catch (e) {}
    };
    send("open"); send("invite_opened");
    // The room's own record that the invite page was opened by a person
    // (link-preview robots don't run this), for the admin invite chart.
    try { if (${JSON.stringify(opts.roomId || "").replace(/</g, "\\u003c")}) fetch("/r/" + ${JSON.stringify(opts.roomId || "").replace(/</g, "\\u003c")} + "/api/funnel", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ step: "invite_page_opened" }) }).catch(function () {}); } catch (e) {}
    // Tells the inviter's room page the invite was opened (not when it's the
    // inviter checking their own link in this browser).
    try { var seenRoom = ${JSON.stringify(opts.roomId || "").replace(/</g, "\\u003c")}; if (seenRoom && !localStorage.getItem("sameSkyViewer:" + seenRoom)) fetch("/api/invite-event", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ room: seenRoom, step: "seen" }) }).catch(function () {}); } catch (e) {}
    // Answer first: keep what they typed so the room saves it right after
    // they join (same site, so the room page can read it).
    var ans = document.getElementById("myAns");
    var accB = document.getElementById("acceptBtn");
    var ANS_KEY = "nearuneInviteAnswer:" + ${JSON.stringify(opts.roomId || "").replace(/</g, "\\u003c")};
    var acceptLabel = accB ? accB.textContent : "";
    var answerLabel = ${JSON.stringify(T(tr, "Answer and join")).replace(/</g, "\\u003c")};
    if (ans) {
      try { var old = JSON.parse(localStorage.getItem(ANS_KEY) || "null"); if (old && old.text) ans.value = old.text; } catch (e) {}
      var sync = function () {
        if (accB) accB.textContent = ans.value.trim() ? answerLabel : acceptLabel;
        try {
          if (ans.value.trim()) localStorage.setItem(ANS_KEY, JSON.stringify({ text: ans.value.slice(0, 2000), qKey: ans.getAttribute("data-qkey") || "", at: Date.now() }));
          else localStorage.removeItem(ANS_KEY);
        } catch (e) {}
      };
      ans.addEventListener("input", sync); sync();
    }
    // Which button they tapped, for the room's invite notes in Slack.
    var ROOM = ${JSON.stringify(opts.roomId || "").replace(/</g, "\\u003c")};
    var tell = function (step) {
      if (!ROOM) return;
      try { fetch("/api/invite-event", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ room: ROOM, step: step }) }).catch(function () {}); } catch (e) {}
    };
    var webs = document.querySelectorAll("a.web");
    for (var wi = 0; wi < webs.length; wi++) webs[wi].addEventListener("click", function () { if (phoneOrTablet) tell("browser_fallback_tap"); tell("web"); });
    // On a computer there's no app to offer, so skip this page and go
    // straight to joining (Mark, Dec 2: three clicks was too many). Phones
    // and iPads (which can say "Macintosh") still see the app choice.
    var uaC = navigator.userAgent || "";
    var phoneOrTablet = /Android|iPhone|iPad|iPod|Mobile/i.test(uaC) || (/Macintosh/.test(uaC) && navigator.maxTouchPoints > 1);
    var acc = document.getElementById("acceptBtn");
    // (Computers used to skip straight to joining in the browser; app first
    // now, so they see the store badges too. Mark, Dec 8.)
    var bs = document.querySelectorAll("a.badge, a.badge2");
    for (var bi = 0; bi < bs.length; bi++) bs[bi].addEventListener("click", function () {
      tell("store");
      send("invite_to_store");
      send(/play\.google/.test(this.getAttribute("href") || "") ? "invite_to_store_google" : "invite_to_store_apple");
      // Hold this invite so the app opens straight to it after install.
      var held = { dest: DEST };
      try { if (ans && ans.value.trim()) held.ans = { text: ans.value.trim().slice(0, 2000), qKey: ans.getAttribute("data-qkey") || "" }; } catch (e) {}
      try { fetch("/api/deferred-invite", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify(held) }).catch(function () {}); } catch (e) {}
      try { if (navigator.clipboard) navigator.clipboard.writeText(location.href).catch(function () {}); } catch (e) {}
    });
  } catch (e) {}
})();
</script>
</body>
</html>
`;
}

// The page behind the iPhone (/a/) and Android (/g/) store links (Mark, Dec 9).
// It used to send phones straight to the store, but a page can only copy to
// the clipboard on a tap, so the invite never reached the app's "Paste your
// invite link" box when the first open couldn't match the network (iCloud
// Private Relay, Wi-Fi vs cellular). Now one tap copies the invite and then
// opens the store. Inside the app it still forwards straight to the invite.
export function buildStoreTapPage(opts: { inviter: string; roomId: string; dest: string; store: string; apple: string; play: string; intent: string; copyText: string; web?: string; tr?: Tr; lang?: string }): string {
  const who = opts.inviter || "Someone";
  const J = (v: string) => JSON.stringify(v).replace(/</g, "\\u003c");
  const t = (en: string) => esc(T(opts.tr, en, who));
  return `<!doctype html><html lang="${esc(opts.lang || "en")}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Nearune</title>
<style>body{margin:0;font-family:system-ui,-apple-system,sans-serif;background:#FFF7EC;color:#1F1A17;display:flex;align-items:center;justify-content:center;min-height:100vh;text-align:center;padding:24px;box-sizing:border-box}
.c{max-width:360px;width:100%}h1{font-size:1.5rem;line-height:1.25;margin:0 0 10px}p{margin:0 0 22px;color:#5B4D42;line-height:1.45}
.b{display:block;background:#A8522A;color:#fff;text-decoration:none;font-weight:800;font-size:1.15rem;border-radius:999px;padding:17px 22px;margin:0 0 16px}
.n{font-size:.86rem;color:#6F6054;margin:0}.w{display:block;border:2px solid #A8522A;color:#A8522A;text-decoration:none;font-weight:700;font-size:1rem;border-radius:999px;padding:13px 20px;margin:24px 0 0}.s{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin:0 0 16px}.s img{display:block;height:48px;width:auto}.f{margin:-10px 0 22px;font-weight:700;color:#1F1A17}</style></head><body>
<div class="c"><h1>${t("{0} invited you to Nearune")}</h1><p>${t("Get the app, and it opens right into {0}'s room.")}</p>
<p class="f">${t("Joining by invite gives you the full version of Nearune.")}</p>
<a id="go" class="b" href="${esc(opts.store)}">${t("Get Nearune")}</a>
<div class="s" id="badges"><a id="apple" href="${esc(opts.apple)}"><img src="/app-store-badge.png" alt="Download on the App Store"></a><a id="play" href="${esc(opts.play)}"><img src="/google-play-badge.svg" alt="Get it on Google Play"></a></div>
<p class="n">${t("This also copies your invite. If the app opens without {0}'s room, tap Paste your invite link.")}</p>
<a id="web" class="w" href="${esc(opts.dest)}">${t("Join here in your browser instead")}</a></div>
<script>(function(){var dest=${J(opts.dest)},store=${J(opts.store)},intent=${J(opts.intent)},copy=${J(opts.copyText)},room=${J(opts.roomId)};
try{if(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform()){location.replace(dest);return;}}catch(e){}
try{if(/Macintosh/i.test(navigator.userAgent||"")&&!(navigator.maxTouchPoints>1)){location.replace(${J(opts.web || "")});return;}}catch(e){}
// Analytics invite funnel (Mark, Dec 13): since Dec 8 most friends open the
// iPhone/Android link, which lands here, not on the /j/ page, so "opened" and
// "to App Store" were missing them. Same anonymous device ID as the /j/ page.
var jd="";try{jd=localStorage.getItem("nearuneDevice")||"";if(!/^[A-Za-z0-9]{16,64}$/.test(jd)){var jc="abcdefghijklmnopqrstuvwxyz0123456789";jd="";for(var ji=0;ji<24;ji++)jd+=jc.charAt(Math.floor(Math.random()*jc.length));localStorage.setItem("nearuneDevice",jd);}}catch(e){}
function jsend(step){if(!jd)return;try{fetch("/api/journey",{method:"POST",keepalive:true,headers:{"content-type":"application/json"},body:JSON.stringify({device:jd,step:step,platform:"web"})}).catch(function(){});}catch(e){}}
jsend("open");jsend("invite_opened");
try{if(!localStorage.getItem("sameSkyViewer:"+room))fetch("/api/invite-event",{method:"POST",keepalive:true,headers:{"content-type":"application/json"},body:JSON.stringify({room:room,step:"seen"})}).catch(function(){});}catch(e){}
var go=document.getElementById("go"),apple=document.getElementById("apple"),play=document.getElementById("play"),android=/Android/i.test(navigator.userAgent||"");
if(android){go.setAttribute("href",intent);play.parentNode.insertBefore(play,apple);}
// Their choice to skip the app: the link itself goes to the room's own join form.
document.getElementById("web").addEventListener("click",function(){try{fetch("/api/invite-event",{method:"POST",keepalive:true,headers:{"content-type":"application/json"},body:JSON.stringify({room:room,step:"browser_fallback_tap"})}).catch(function(){});}catch(e){}});
function old(){try{var x=document.createElement("textarea");x.value=copy;x.setAttribute("readonly","");x.style.position="fixed";x.style.opacity="0";document.body.appendChild(x);x.select();x.setSelectionRange(0,99999);document.execCommand("copy");document.body.removeChild(x);}catch(e){}}
// Get Nearune and both badges do the same: log the tap, copy the invite, go to the store.
function wire(el,url,which){el.addEventListener("click",function(ev){ev.preventDefault();var done=false;
function leave(){if(done)return;done=true;location.href=url;}
try{fetch("/api/invite-event",{method:"POST",keepalive:true,headers:{"content-type":"application/json"},body:JSON.stringify({room:room,step:"store_tap",store:which})}).catch(function(){});}catch(e){}
jsend("invite_to_store");jsend("invite_to_store_"+(which||(android?"google":"apple")));
try{navigator.clipboard.writeText(copy).then(leave,function(){old();leave();});}catch(e){old();leave();}
setTimeout(leave,800);});}
wire(go,android?intent:store,"");wire(apple,apple.href,"apple");wire(play,play.href,"google");})();</script>
</body></html>`;
}
