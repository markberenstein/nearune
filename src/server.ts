import { renderInviteCard, cardCanDraw } from "./og-invite";
import { uiTranslateBatch } from "./ui-translate";
// Nearune — Bun HTTP server. Room-scoped: "/" is the original room (same
// as the single-file version always was), "/r/<roomId>" is any other room,
// and "/new" lets anyone spin up a fresh private room for themselves.

import { roomExists, readSideFile, writeSideFile } from "./storage";
import { screenText } from "./moderation";
import { startStatsSchedule, refreshStats } from "./stats";
import { isPerson, type PersonKey, type State } from "./types";
import {
  observeStates,
  loadState,
  saveState,
  createRoom,
  deleteRoom,
  puzzleImageKey,
  localPuzzlePath,
  photoKey,
  localPhotoPath,
  videoKey,
  localVideoPath,
  useS3,
  s3,
  ensurePuzzleMigrated,
  addToEmailIndex,
  lookupEmailIndex,
  removeFromEmailIndex,
  listRoomIds,
  loadRoomAliases,
  addRoomAlias,
  roomSlug,
} from "./storage";
import { resolveTranslation, translateEmailStrings, langCodeForName } from "./translate";
import { cloneVoice, deleteVoice, synthesizeSpeech, parseVoiceSample, defaultVoiceId } from "./voice";
import { aiGuessMatches, moderateContent, moderateContentDetail, guessPlaceFromImage, voiceGenderForName } from "./ai";
import { regionAbbr } from "./usstates";
import { resolveTimezoneFromLocation, resolveLocationInfo, isBlockedLocation, isCityLevelLocation, searchPlaces, canonicalPlaceLabel, resolveCountryCode, resolveCoords } from "./geo";
import { holidaysOn } from "./holidays";
import { currentWeather } from "./weather";
import { topLocalStory } from "./localnews";
import { newRound } from "./nhie";
import { topSongs, previewClip } from "./music";
import { themeSongsForRoom } from "./themesong";
import { linkCodeFor, linkWithCode, saveAlbaSong, unlinkByToken, unlinkPerson, linkStatus } from "./albalink";
import { topMovies } from "./movies";
import { PUZZLE_TOTAL, puzzleTotal, puzzleUnlockedCount, json, isValidEmail, readJson, sendEmail, todayKeyPT, todayKeyFor, guessMatches, advanceQueue, forClient, hashEmail, unansweredCount, isSoloRoom, effectiveLocation, effectiveTz, normalizeInstagramHandle } from "./util";
import { APP_STORE_BADGE_B64 } from "./badge";
import { GOOGLE_PLAY_BADGE_SVG, GOOGLE_PLAY_BADGE_PNG_B64, GOOGLE_PLAY_URL } from "./play-badge";
import { buildPageHtml, buildNewRoomPage, buildRecoverPage, buildPrivacyPage, buildSupportPage, buildTermsPage, buildChildSafetyPage, buildManifestJson, buildServiceWorkerJs } from "./page";

// The app's question lists live in the page script; a question sent with an
// invite is only shown on the invite page if it appears there word for word.
let knownQuestionSource = "";
function isKnownQuestion(q: string): boolean {
  if (!knownQuestionSource) { try { knownQuestionSource = buildPageHtml("", todayKeyPT()); } catch { return false; } }
  return q.length >= 10 && knownQuestionSource.includes(JSON.stringify(q));
}
import { rateLimit, clientIp } from "./rate-limit";
import { buildGetPage } from "./get-page";
import { buildInvitePage, buildExpiredInvitePage, buildStoreTapPage, INVITE_STRINGS, STORE_TAP_STRINGS } from "./invite-page";
import { buildHomePage } from "./home-page";
import { friendJoin, friendStatus, friendCancel, friendBlock, friendSetPush, friendRequeue, friendSeenRoom, friendRoomNotify, friendCancelRoom, friendGate, type FriendProfile } from "./friend";
import { recordFunnel, recordLanding, recordTime, recordRoomUse, isValidFunnelDevice, isFunnelStep, bumpSlackCount, slackCounts, slackSummaryDone, onceFlag } from "./funnel";
import { startQaSchedule, lastQaReport, runQa, roomQaOnce } from "./qa";
const tzBackfillAt = new Map<string, number>();
import { sendPush, pushConfigured, vapidPublicKey, anyPushConfigured, setBadgeResolver, rememberPushLang } from "./push";
import { handleCircle } from "./circle";
import { buildConnectPage } from "./nearune-connect";
import { viciniSweep } from "./circle-notify";
import { handleViciniRoom } from "./vicini-link";
import { buildStartPage } from "./vicini-start";
// Deferred invites: network -> invite destination for 48 hours (see
// /api/deferred-invite). Saved so an app update doesn't drop them; the
// network address itself is never stored, only a one-way hash of it.
const deferredInvites = new Map<string, { dest: string; at: number; id?: string; cc?: string; inviter?: string; ans?: any }>();
const DEFERRED_FILE = "side/deferred-invites.json";
function deferredKey(ip: string): string {
  return new Bun.CryptoHasher("sha256").update((Bun.env.EMAIL_HASH_SECRET || "nearune") + "|deferred|" + ip).digest("hex").slice(0, 32);
}
let deferredSaveTimer: any = null;
function saveDeferredSoon() {
  if (deferredSaveTimer) return;
  deferredSaveTimer = setTimeout(() => {
    deferredSaveTimer = null;
    writeSideFile(DEFERRED_FILE, JSON.stringify(Object.fromEntries(deferredInvites))).catch(() => {});
  }, 2000);
}
readSideFile(DEFERRED_FILE).then((t) => {
  if (!t) return;
  try {
    const cut = Date.now() - 48 * 60 * 60 * 1000;
    const o = JSON.parse(t);
    for (const k of Object.keys(o)) if (o[k] && o[k].at > cut && typeof o[k].dest === "string" && !deferredInvites.has(k)) deferredInvites.set(k, o[k]);
  } catch {}
}).catch(() => {});
setInterval(() => { const cut = Date.now() - 48 * 60 * 60 * 1000; let ch = false; for (const [k, v] of deferredInvites) if (v.at < cut) { deferredInvites.delete(k); ch = true; } if (ch) saveDeferredSoon(); }, 10 * 60 * 1000);

// Vulgar / NSFW screen for text people write. Returns a Response to send back
// when the text is rejected (friend rooms), otherwise null. Every hit is
// recorded for the admin page.
// A blocked photo, puzzle or note (Mark, Nov 30): tell the person what to
// change, and post a line to #nearune-alert. Never includes the picture or
// the words themselves.
const WHY_LABEL: Record<string, string> = { sexual: "too revealing or sexual", minor: "may involve a minor", violence: "violent", selfharm: "self-harm", hate: "hateful", threat: "threatening", drugs: "drugs", weapon: "weapons", other: "against the rules" };
function blockedResponse(roomId: string, kind: string, d: { part?: string; why?: string }): Response {
  const why = d.why || "other";
  slackPost(":octagonal_sign: Blocked a " + (d.part === "text" ? "note" : "picture") + " (" + kind + ") in room " + roomId + ": " + (WHY_LABEL[why] || why) + ".", "content-block");
  return json({ error: "inappropriate", part: d.part || "image", why }, { status: 422 });
}
async function moderate(roomId: string, who: string, kind: string, text: string, confirmed = false): Promise<Response | null> {
  const word = screenText(text);
  if (!word) return null;
  // Rooms between people who know each other: warn first and let the writer
  // edit. Nothing is saved or logged until they choose to post it anyway.
  if (!confirmed && (await loadState(roomId)).origin !== "friend") {
    return new Response(JSON.stringify({ error: "flagged_confirm" }), { status: 409, headers: { "content-type": "application/json" } });
  }
  let friend = false;
  await saveState(roomId, (s) => {
    friend = s.origin === "friend";
    if (!s.flags) s.flags = [];
    if (s.flags.length < 100) s.flags.push({ at: new Date().toISOString(), who, kind, word, excerpt: text.slice(0, 120) });
  });
  console.log("[moderation] room=" + roomId + " kind=" + kind + " who=" + who + " word=" + word + (friend ? " blocked" : " logged"));
  return friend ? new Response(JSON.stringify({ error: "content_blocked" }), { status: 422, headers: { "content-type": "application/json" } }) : null;
}


// Counts rooms created today (Pacific time). Scanned once per day / process
// start, then incremented as rooms are created.
const regToday = { day: "", n: 0 };
function pacificDay(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
// Slack heads-up at every 10th new room of the day (10, 20, ... 100). Needs a
// Slack "Incoming Webhook" URL in SLACK_WEBHOOK_URL; without one this does
// nothing. Fire-and-forget so it can never slow down or break room creation.
function notifyRoomMilestone(n: number): void {
  const hook = Bun.env.SLACK_WEBHOOK_URL;
  if (!hook || n < 10 || n % 10 !== 0) return;
  const text = ":tada: Nearune: " + n + " new rooms created today (" + pacificDay(new Date()) + ").";
  fetch(hook, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) })
    .then((r) => { if (!r.ok) console.error("[slack] milestone post failed status=" + r.status); })
    .catch((e) => console.error("[slack] milestone post error", e));
}

// Slack note to #nearune-app (the SLACK_WEBHOOK_URL webhook) when someone's
// sign-up is turned away because their city is in a blocked country. The
// phone retries a few times, so one note per room and country per 30 minutes.
const signupBlockedSent = new Map<string, number>();
function notifySignupBlocked(room: string, country: string, via: string): void {
  const hook = Bun.env.SLACK_WEBHOOK_URL;
  if (!hook) return;
  const k = room + "|" + country;
  const last = signupBlockedSent.get(k) || 0;
  if (Date.now() - last < 30 * 60 * 1000) return;
  signupBlockedSent.set(k, Date.now());
  if (signupBlockedSent.size > 500) signupBlockedSent.clear();
  let countryName = country || "a blocked country";
  try { if (country) countryName = (new Intl.DisplayNames(["en"], { type: "region" }).of(country) || country) + " (" + country + ")"; } catch {}
  const when = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date());
  const text = ":no_entry: Nearune sign-up blocked: city is in " + countryName + ". Room " + room + ", " + via + ", " + when + " PT.";
  fetch(hook, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) })
    .then((r) => { if (!r.ok) console.error("[slack] signup-blocked post failed status=" + r.status); })
    .catch((e) => console.error("[slack] signup-blocked post error", e));
}

// Invite link activity, posted to #nearune-app so Mark can see whether the
// person who got an invite ever taps it, and where they stop:
//   preview = the link was pasted into a chat app (WhatsApp, iMessage...)
//   opened  = a person tapped it and saw the invite page
//   store / accept / web = which button they tapped on the invite page
//   joined  = they finished joining the room
// One note per room and step per 20 minutes (link previews load repeatedly).
const inviteEventSent = new Map<string, number>();
const friendSeenAt = new Map<string, number>(); // waiting friend room -> last check-in (ms)
function waitedSince(iso: any): string {
  const t = Date.parse(String(iso || ""));
  if (!isFinite(t)) return "";
  const m = Math.max(0, Math.round((Date.now() - t) / 60000));
  return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + (m % 60) + " min";
}
function inviteDevice(ua: string): string {
  const os = /iPad/i.test(ua) ? "iPad" : /iPhone|iPod/i.test(ua) ? "iPhone" : /Android/i.test(ua) ? "Android" : /Windows/i.test(ua) ? "Windows" : /Macintosh|Mac OS X/i.test(ua) ? "Mac" : "other device";
  const app = /; ?wv\)/.test(ua) && !/Instagram|FBAN|FBAV|FB_IAB|WhatsApp|Line\//i.test(ua) ? "Nearune app" : /Instagram/i.test(ua) ? "Instagram" : /FBAN|FBAV|FB_IAB/i.test(ua) ? "Facebook" : /WhatsApp/i.test(ua) ? "WhatsApp" : /Line\//i.test(ua) ? "LINE" : /CriOS|Chrome\//i.test(ua) ? "Chrome" : /Firefox|FxiOS/i.test(ua) ? "Firefox" : /Safari\//i.test(ua) ? "Safari" : "";
  return app ? os + ", " + app : os;
}
const PREVIEW_BOTS: [RegExp, string][] = [
  [/WhatsApp/i, "WhatsApp"], [/facebookexternalhit|Facebot/i, "Messenger/Instagram/iMessage"], [/Twitterbot/i, "iMessage/X"],
  [/TelegramBot/i, "Telegram"], [/Slackbot/i, "Slack"], [/Discordbot/i, "Discord"], [/LinkedInBot/i, "LinkedIn"],
  [/SkypeUriPreview|Teams/i, "Skype/Teams"], [/Snapchat/i, "Snapchat"], [/Viber/i, "Viber"], [/Line\//i, "LINE"],
  [/Googlebot|bingbot|Applebot|bot\b|crawler|spider|preview/i, "a link preview"],
];
function previewBotName(ua: string): string {
  // WhatsApp's in-app browser is a real person; its preview fetcher has no "Mozilla".
  if (/WhatsApp/i.test(ua) && /Mozilla/i.test(ua) && /Mobile/i.test(ua) && !/WhatsApp\/[\d.]+ [AW]$/i.test(ua)) return "";
  for (const [re, name] of PREVIEW_BOTS) if (re.test(ua)) return name;
  return "";
}
// Rooms that got the Nov 26 "send your link again" alert, so Slack can say
// when one of them comes back to life (Mark wants to know the fix worked).
let alertedCache: { at: number; rooms: Set<string> } | null = null;
async function alertedRooms(): Promise<Set<string>> {
  if (alertedCache && Date.now() - alertedCache.at < 5 * 60 * 1000) return alertedCache.rooms;
  const rooms = new Set<string>();
  try {
    const rec = JSON.parse((await readSideFile("alert-invite-2026-11-26.json")) || "null");
    for (const k of (rec && rec.done) || []) rooms.add(String(k).split(":")[0]);
  } catch {}
  alertedCache = { at: Date.now(), rooms };
  return rooms;
}
// Far-from-their-city flags go to #nearune-alert (Mark, Nov 27) through
// their own webhook, SLACK_ALERTS_WEBHOOK_URL; until that's set they fall
// back to the usual channel.
const ALERT_CHANNEL_TAGS = new Set(["far-signup", "traveling", "report", "content-block", "feedback"]);
function slackPost(text: string, tag: string): void {
  console.log("[" + tag + "] " + text);
  const hook = (ALERT_CHANNEL_TAGS.has(tag) && Bun.env.SLACK_ALERTS_WEBHOOK_URL) || Bun.env.SLACK_WEBHOOK_URL;
  if (!hook) return;
  fetch(hook, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) })
    .then((r) => { if (!r.ok) console.error("[slack] " + tag + " post failed status=" + r.status); })
    .catch((e) => console.error("[slack] " + tag + " post error", e));
}
const resendSlackSent = new Set<string>();
const shoutSlackSent = new Set<string>();
// Notifications go out in each person's own language: match every push
// subscription to its person's language as rooms load and save.
observeStates((st: any) => {
  const subs = st && st.pushSubs; if (!subs) return;
  for (const k of Object.keys(subs)) {
    const p = st.people && st.people[k];
    let code = p && p.language ? langCodeForName(String(p.language)) : null;
    if (code === "pt" && /Portugal$/i.test(String((p && p.location) || ""))) code = "pt-PT";
    rememberPushLang(subs[k], code);
  }
});
// Make a friend rooms start limited (no photos, puzzle or links) until both
// people choose Become friends.
const FRIENDS_AFTER_DAYS = 3;
function friendLimited(st: any): boolean { return !!st && st.origin === "friend" && !st.friendsAt; }
function daysBothAnswered(st: any): number {
  return Object.values((st && st.answers) || {}).filter((a: any) => a && a.mark && a.mark.text && a.nikita && a.nikita.text).length;
}
// Mark's funnel channels (Nov 27): one Slack incoming webhook each, set as
// Railway variables. A missing variable just skips that channel.
//   SLACK_LANDING_WEBHOOK_URL  -> #nearune-1-landing-view
//   SLACK_STORETAP_WEBHOOK_URL -> #nearune-2-store-tap
//   SLACK_DOWNLOAD_WEBHOOK_URL -> #nearune-3-download (first open of the app on a new phone)
//   SLACK_SIGNUP_WEBHOOK_URL   -> #nearune-4-sign-up
//   SLACK_INVITE_WEBHOOK_URL   -> #nearune-5-invite-sent
//   SLACK_OPENED_WEBHOOK_URL   -> #nearune-6-invite-opened
//   SLACK_JOINED_WEBHOOK_URL   -> #nearune-7-joined
//   SLACK_BOTH_WEBHOOK_URL     -> #nearune-8-both-answered
//   SLACK_MATCHED_WEBHOOK_URL  -> #nearune-matched
//   SLACK_SUMMARY_WEBHOOK_URL  -> #nearune-daily-summary (8 AM Pacific)
type SlackStep = "LANDING" | "STORETAP" | "DOWNLOAD" | "SIGNUP" | "INVITE" | "OPENED" | "JOINED" | "BOTH" | "MATCHED" | "SUMMARY" | "SHOUT";
function slackFunnel(which: SlackStep, text: string): void {
  console.log("[slack-" + which.toLowerCase() + "] " + text);
  if (which !== "SUMMARY") bumpSlackCount(pacificDay(new Date()), which).catch(() => {});
  const hook = Bun.env["SLACK_" + which + "_WEBHOOK_URL"];
  if (!hook) return;
  fetch(hook, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) })
    .then((r) => { if (!r.ok) console.error("[slack] " + which + " post failed status=" + r.status); })
    .catch((e) => console.error("[slack] " + which + " post error", e));
}
function nowPT(): string {
  try { return new Date().toLocaleString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " PT"; } catch { return ""; }
}

function notifyInviteEvent(room: string, step: string, st: any, extra: string): void {
  const k = room + "|" + step;
  const last = inviteEventSent.get(k) || 0;
  if (Date.now() - last < 20 * 60 * 1000) return;
  inviteEventSent.set(k, Date.now());
  if (inviteEventSent.size > 1000) inviteEventSent.clear();
  const ppl = (st && st.people) || {};
  const inviterKey = (["mark", "nikita"] as const).find((p) => ppl[p] && ppl[p].confirmed && !(st.pendingInvite && st.pendingInvite[p]));
  const inviter = inviterKey ? String(ppl[inviterKey].name || "Someone") : "Someone";
  const f = (st && st.funnel) || {};
  const sentIso = f.invite_shared || f.invite_emailed || "";
  const waited = waitedSince(sentIso);
  const what =
    step === "preview" ? ":speech_balloon: " + inviter + "'s invite link was pasted into " + extra + " (the chat loaded its preview)" :
    step === "opened" ? ":eyes: " + inviter + "'s invite was opened (" + extra + ")" :
    step === "store" ? ":arrow_down: Invite to " + inviter + "'s room: tapped Get the app (" + extra + ")" :
    step === "accept" ? ":arrow_down: Invite to " + inviter + "'s room: tapped Accept invite, going to the app store (" + extra + ")" :
    step === "web" ? ":globe_with_meridians: Invite to " + inviter + "'s room: tapped Accept invite, joining in the browser (" + extra + ")" :
    step === "joined" ? ":tada: " + extra + " joined " + inviter + "'s room" :
    "Invite to " + inviter + "'s room: " + step;
  const text = what + ". Room " + room + (waited ? ", " + waited + " after the invite was sent" : "") + ".";
  console.log("[invite-event] room=" + room + " step=" + step + (extra ? " " + JSON.stringify(extra) : ""));
  if (step === "opened") slackFunnel("OPENED", text + " · " + nowPT());
  if (step === "joined") {
    inviteJoinCount().then((n) => {
      slackFunnel("JOINED", text + " Invite joins since the fix: " + n + " of " + INVITE_GOAL + " · " + nowPT());
      if (n >= INVITE_GOAL) onceFlag("inviteGoal" + INVITE_GOAL).then((had) => {
        if (had) return;
        onceFlag("inviteGoal" + INVITE_GOAL, true).catch(() => {});
        slackFunnel("SUMMARY", ":trophy: *Goal reached:* " + n + " people have joined from an invite since the fix (Nov 26). Time for the marketing blitz. · " + nowPT());
      }).catch(() => {});
    }).catch(() => slackFunnel("JOINED", text + " · " + nowPT()));
  }
  const hook = Bun.env.SLACK_WEBHOOK_URL;
  if (!hook) return;
  fetch(hook, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) })
    .then((r) => { if (!r.ok) console.error("[slack] invite-event post failed status=" + r.status); })
    .catch((e) => console.error("[slack] invite-event post error", e));
}

// The first time a person opens a waiting invite, remember it on the invite,
// so the inviter's room page can stop saying "Not opened yet". Chat preview
// robots never get here (it's only called from /api/invite-event).
async function markInviteOpened(roomId: string): Promise<void> {
  const st = await loadState(roomId);
  const k = (["mark", "nikita"] as PersonKey[]).find((p) => { const pi = st.pendingInvite && st.pendingInvite[p]; return !!(pi && !pi.openedAt && inviteLive(pi)); });
  if (!k) return;
  await saveState(roomId, (s) => { const pi = s.pendingInvite && s.pendingInvite[k]; if (pi && !pi.openedAt) pi.openedAt = new Date().toISOString(); });
}

// Counting reads every room, which right after a restart means hundreds of
// storage reads (about 30 seconds). Dec 8: that made "Start a new room" hang
// after each deploy until the phone gave up. One count runs at a time, and
// creating a room waits at most a moment for it (see roomsCreatedTodayQuick).
let regCountRun: Promise<number> | null = null;
async function roomsCreatedToday(): Promise<number> {
  const day = pacificDay(new Date());
  if (regToday.day === day) return regToday.n;
  if (!regCountRun) {
    regCountRun = (async () => {
      let n = 0;
      try {
        for (const id of await listRoomIds()) {
          if (!id) continue;
          const st = await loadState(id);
          // Only rooms someone actually signed up in count toward the cap;
          // a tap on "Invite your first Nearune partner" that went nowhere doesn't.
          const signedUp = Object.values(st.people || {}).some((p: any) => p && p.name);
          if (signedUp && st.createdAt && pacificDay(new Date(st.createdAt)) === day) n++;
        }
      } catch {}
      regToday.day = day;
      regToday.n = n;
      return n;
    })().finally(() => { regCountRun = null; });
  }
  return regCountRun;
}
// For the create-room check: never keep a person waiting on a full count.
// If it isn't ready within 1.5s, use the last known number (the daily cap
// is a soft guardrail; being a room or two over is fine).
async function roomsCreatedTodayQuick(): Promise<number> {
  const day = pacificDay(new Date());
  if (regToday.day === day) return regToday.n;
  const quick = await Promise.race([roomsCreatedToday(), new Promise<null>((r) => setTimeout(() => r(null), 1500))]);
  return quick === null ? (regToday.day === day ? regToday.n : 0) : quick;
}
// Warm the count (and the room cache) shortly after boot, not on someone's tap.
setTimeout(() => { roomsCreatedToday().catch(() => {}); }, 5000);


const FUNNEL_STEPS = new Set([
  "reg_screen", "reg_city", "reg_name", "reg_email", "reg_clicked",
  "reg_err_city", "reg_err_name", "reg_err_filler", "reg_err_relationship", "reg_err_server",
  "confirm_screen", "invite_screen", "invite_step",
  // The invite actually went out: link copied or shared, or email sent.
  "invite_shared", "invite_emailed",
  // What happened in the share screen after Send: finished (picked an app or
  // person), closed without sending, or copied the link instead.
  "invite_share_done", "invite_share_cancel", "invite_copied", "share_catch_shown", "share_catch_sent", "share_catch_remind", "share_catch_later","invite_page_opened", "invite_answer_step", "invite_answered_first", "invite_answer_skipped", "friend_answered_first", "alba_pill_shown", "alba_pill_tap", "vicini_offer_shown", "vicini_offer_tap", "vicini_started", "vicini_join_shown", "vicini_joined", "vicini_opened", "vicini_shared", "friend_streak_invite_shown", "friend_streak_invite_tap", "friend_ask_shown", "friend_ask_sent", "friend_ask_yes",
  "invite_via_messages", "invite_via_whatsapp", "invite_via_mail", "invite_via_messenger", "invite_via_instagram", "invite_via_telegram", "invite_via_otherchat", "invite_via_sms", "invite_via_copy", "invite_via_sheet", "invite_via_other", "invite_via_email", "invite_email_open",
  "reach_yes", "reach_unsure", "reach_notsent",
  // Changed the "Invitation language" picker on the invite card.
  "invite_lang_changed",
  // The "let them know it's coming" note appeared after the invite went out.
  "headsup_shown",
  // Tapped "While you wait, get matched with someone now" after sending.
  "invite_wait_friend",
  "shout_shown", "shout_tap", "shout_done", "shout_fb", "shout_ig", "shout_more",
  "start_choice_shown", "start_choice_invite",
  // Question first: picked who it's for, saw today's question, typed, tapped Send.
  "fq_who", "fq_question", "fq_typed", "fq_sent",
  // Picked "Not sure yet? Match me with someone" (Make a friend) instead.
  "fq_friend",
]);

const PORT = Number(Bun.env.PORT) || 3000;

function parseRoom(pathname: string): { roomId: string; restPath: string } {
  const m = pathname.match(/^\/r\/([a-zA-Z0-9]{1,40})(\/.*)?$/);
  if (m) return { roomId: m[1], restPath: m[2] && m[2].length > 0 ? m[2] : "/" };
  return { roomId: "", restPath: pathname };
}

// Sign-up trouble log. Any failed (4xx/5xx) call on the create / register /
// invite / accept steps is written as one line with the room, step, status,
// the error code, and the coarse device + language — never names, emails,
// locations or other request content. Lets us see where a visitor stalled.
// Room name typed by the first person on the setup screen (the home screen's
// first tile creates the room with no name). Only applies while nobody has
// signed up and the room has no name. Sets the title, and when the name
// makes a usable code, a friendlier room code ("oursky", or "oursky47" if
// taken) — the original id keeps working.
async function applySignupRoomName(roomId: string, raw: unknown): Promise<"ok" | "blocked" | "skip"> {
  const nm = typeof raw === "string" ? raw.trim().slice(0, 40) : "";
  if (!nm || !roomId) return "skip";
  const cur = await loadState(roomId);
  if (cur.roomName || Object.values(cur.people || {}).some((p: any) => p && p.confirmed)) return "skip";
  const verdict = await moderateContent({ text: nm });
  console.log("[room-name] \"" + nm + "\" screening=" + verdict + " (setup)");
  if (verdict === "blocked") return "blocked";
  const stem = roomSlug(nm);
  let code = "";
  if (stem.length >= 4 && stem !== roomId) {
    for (let i = 0; i < 12 && !code; i++) {
      const cand = i === 0 ? stem : stem + String(10 + Math.floor(Math.random() * 90));
      if (await addRoomAlias(cand, roomId)) code = cand;
    }
  }
  await saveState(roomId, (s) => { if (!s.roomName) s.roomName = nm; if (code && !s.roomCode) s.roomCode = code; });
  return "ok";
}

const SIGNUP_PATHS = new Set(["/api/create-room", "/api/register", "/api/invite", "/api/accept-invite", "/api/confirm", "/api/geo"]);
function logSignupFailure(req: Request, pathname: string, res: Response): void {
  try {
    const { roomId, restPath } = parseRoom(pathname);
    const step = pathname === "/api/create-room" ? pathname : restPath;
    if (!SIGNUP_PATHS.has(step) || res.status < 400) return;
    const ua = req.headers.get("user-agent") || "";
    const device = /iPad/i.test(ua) ? "iPad" : /iPhone|iPod/i.test(ua) ? "iPhone" : /Android/i.test(ua) ? "Android" : /Windows/i.test(ua) ? "Windows" : /Macintosh|Mac OS X/i.test(ua) ? "Mac" : "other";
    // The Android app runs in Android's WebView, whose user agent also says Chrome and Safari but adds "; wv)" — that
    // marked every Android app user as "Android web". (Facebook and Instagram's own browsers are WebViews too: still web.)
    const kind = /; ?wv\)/.test(ua) && !/Instagram|FBAN|FBAV|FB_IAB|WhatsApp|Line\//i.test(ua) ? "app" : /Safari\//.test(ua) || /Chrome\//.test(ua) || /Firefox\//.test(ua) ? "web" : "app";
    const lang = (req.headers.get("accept-language") || "").split(",")[0].trim().slice(0, 12) || "?";
    res.clone().json().then((b: any) => {
      const country = b && typeof b.country === "string" ? b.country.slice(0, 2) : "";
      console.log("[signup-fail] room=" + (roomId || "main") + " step=" + step + " status=" + res.status + " error=" + ((b && b.error) || "?") + (country ? " country=" + country : "") + " via=" + device + " " + kind + " " + lang);
      if (b && b.error === "region_unavailable") notifySignupBlocked(roomId || "main", country, device + " " + kind + " " + lang);
    }).catch(() => {
      console.log("[signup-fail] room=" + (roomId || "main") + " step=" + step + " status=" + res.status + " via=" + device + " " + kind + " " + lang);
    });
  } catch {}
}

await loadRoomAliases();
// Last room each phone created (hashed address + browser), for the
// "one room at a time" check in /api/create-room. Memory only.
const recentRoomByDevice = new Map<string, { id: string; at: number }>();

Bun.serve({
  port: PORT,
  idleTimeout: 60,
  async fetch(req, server) {
    const res = await handleRequest(req, server);
    const path = new URL(req.url).pathname;
    logSignupFailure(req, path, res);
    // Private pages (rooms, invites, the app's own screens) must never be
    // listed by search engines, even if a link to one is shared publicly.
    if (NOINDEX_PATH.test(path)) {
      try { res.headers.set("X-Robots-Tag", "noindex, nofollow"); } catch (e) {}
    }
    // Public pages: tell search engines which address is the main one, so
    // /get/, /get?utm=... and the Railway domain all count as nearune.ai/get.
    const publicPath = path.length > 1 ? path.replace(/\/+$/, "") : path;
    if (res.status === 200 && SITEMAP_PATHS.includes(publicPath)) {
      try { res.headers.set("Link", '<' + CANONICAL_ORIGIN + publicPath + '>; rel="canonical"'); } catch (e) {}
    }
    // Google Analytics only on the download pages ads point to — never inside
    // rooms or the app (which loads nearune.ai), so answers are never seen.
    if (res.status === 200 && ANALYTICS_PATHS.includes(publicPath)) {
      try {
        const html = await res.text();
        const headers = new Headers(res.headers);
        return new Response(html.replace(/<head>/i, "<head>" + GOOGLE_TAG), { status: 200, headers });
      } catch (e) {}
    }
    return res;
  },
});

// Never Have I Ever pool for a room. Make-a-friend matches just met, so
// they get the new-friends pool (no shared past, nothing romantic) even
// if the room was made before the match code saved relationship on it.
function roomRelationship(s: any): any {
  if (s.origin === "friend") return "friend_match";
  return s.relationship;
}

const NOINDEX_PATH = /^\/(r|j|c)\/|^\/circle|^\/vicini|^\/(home|new|recover)\/?$|^\/api\/|^\/admin/;
// Public pages listed for search engines.
const CANONICAL_ORIGIN = "https://nearune.ai";
const ANALYTICS_PATHS = ["/get", "/military"];
const GOOGLE_TAG = '<script async src="https://www.googletagmanager.com/gtag/js?id=G-C8J788WTJR"></script>' +
  "<script>window.dataLayer = window.dataLayer || [];function gtag(){dataLayer.push(arguments);}gtag('js', new Date());gtag('config', 'G-C8J788WTJR');</script>";
const SITEMAP_PATHS = ["/get","/military", "/support", "/privacy", "/terms", "/child-safety"];

async function handleRequest(req: Request, server: any): Promise<Response> {
    const url = new URL(req.url);
    if (req.method === "GET" && url.pathname === "/robots.txt") {
      const origin0 = ((req.headers.get("x-forwarded-proto") || "").split(",")[0].trim() || url.protocol.replace(":", "")) + "://" + url.host;
      const body = [
        "User-agent: *",
        // Rooms, invites and app screens are kept out of search with a
        // noindex header instead of a Disallow line: a crawler has to load a
        // page to see its noindex, and link-preview bots (WhatsApp, iMessage)
        // must still be able to read invite pages.
        "Disallow: /api/",
        "Disallow: /admin",
        "Allow: /",
        "",
        "Sitemap: " + origin0 + "/sitemap.xml",
        "",
      ].join("\n");
      return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
    }
    if (req.method === "GET" && url.pathname === "/sitemap.xml") {
      const origin0 = ((req.headers.get("x-forwarded-proto") || "").split(",")[0].trim() || url.protocol.replace(":", "")) + "://" + url.host;
      const body = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        SITEMAP_PATHS.map((p) => "  <url><loc>" + origin0 + p + "</loc></url>").join("\n") + "\n</urlset>\n";
      return new Response(body, { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
    }
    // Nearune Circle (group rooms) — off unless GROUP_ROOMS is set; see src/circle.ts.
    // Nearune Connect (src/nearune-connect.ts): a sibling app (Vicini) opens
    // nearune.ai/j/connect, which opens the Nearune app; one tap sends the
    // person back with their code. /j/* already opens Nearune on both phones.
    // "Open Nearune" from a sibling app: opens the Nearune app at its home
    // screen; in a browser (Nearune not installed), the download page.
    if (req.method === "GET" && url.pathname === "/j/home") {
      return new Response(null, { status: 302, headers: { location: "/get", "cache-control": "no-store" } });
    }
    if (req.method === "GET" && url.pathname === "/j/connect") {
      const page = buildConnectPage(url.searchParams.get("app") || "", url.searchParams.get("state") || "");
      if (!page) return new Response("Not found", { status: 404 });
      console.log("[connect] opened app=" + (url.searchParams.get("app") || ""));
      return new Response(page, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
    }
    const circleRes = await handleCircle(req, url);
    if (circleRes) return circleRes;
    // Behind Railway's proxy req.url is plain http; links we hand out (invite,
    // confirm, etc.) must use the public https origin instead.
    const fwdProto = (req.headers.get("x-forwarded-proto") || "").split(",")[0].trim();
    const publicOrigin = fwdProto ? fwdProto + "://" + url.host : url.origin;
    const { roomId, restPath } = parseRoom(url.pathname);

    // Short invite links: /j/<room>/<token> redirects to the full
    // /r/<room>/?invite=<who>&token=<token> form the app already understands.
    // Personal link preview picture for an invite: the inviter's first name
    // and the question (in the invite's language). Falls back to the general
    // picture when there's no question or the script can't be drawn.
    // "Let them know" from an expired invite: one push to the inviter asking
    // them to send a fresh link (at most once every 6 hours per room).
    if (req.method === "POST" && url.pathname === "/api/invite-expired-ping") {
      const body: any = await readJson(req);
      const room = String((body && body.room) || ""), token = String((body && body.token) || "");
      if (!/^[a-zA-Z0-9]{1,40}$/.test(room) || !/^[a-zA-Z0-9-]{6,64}$/.test(token) || !(await roomExists(room))) return json({ ok: false }, { status: 400 });
      const st: any = await loadState(room);
      let who: PersonKey | null = null;
      for (const k of ["mark", "nikita"] as const) {
        const pi = st.pendingInvite && st.pendingInvite[k];
        const ex = st.expiredInvites && st.expiredInvites[token];
        if ((pi && pi.token === token && !inviteLive(pi)) || (ex && ex.who === k)) who = k;
      }
      if (!who) return json({ ok: false }, { status: 404 });
      const inviterKey: PersonKey = who === "mark" ? "nikita" : "mark";
      const sub = st.pushSubs && st.pushSubs[inviterKey];
      if (!sub) return json({ ok: true, notified: false });
      if (!rateLimit("expired-ping:" + room, 1, 6 * 60 * 60 * 1000)) return json({ ok: true, notified: true });
      const w = invitedLabel(st.relationship);
      const res = await sendPush(sub, { title: cap(w) + " tried to open your invite", body: "Your link had expired. Tap to send a fresh one.", tag: "invite-nudge", url: "/r/" + room + "/?resend=1" } as any);
      console.log("[invite-expired-ping] room=" + room + " " + (res.ok ? "sent" : "failed"));
      if (res.gone) await dropDeadPush(room, inviterKey, sub, "expired-invite ping");
      slackFunnel("OPENED", ":hourglass: An expired invite was opened and the inviter was asked to send a new link. Room " + room + " · " + nowPT());
      return json({ ok: true, notified: !!res.ok });
    }
    const ogInv = url.pathname.match(/^\/og\/invite\/([a-zA-Z0-9]{1,40})\/([a-zA-Z0-9-]{6,64})\.png$/);
    if (req.method === "GET" && ogInv) {
      const fallback = () => Response.redirect(publicOrigin + "/share-cards/invite-og.png", 302);
      try {
        const st: any = await loadState(ogInv[1]);
        let pk: PersonKey | null = null;
        for (const k of ["mark", "nikita"] as const) if (st.pendingInvite && st.pendingInvite[k] && st.pendingInvite[k].token === ogInv[2]) pk = k;
        const inv = pk ? st.pendingInvite[pk] : null;
        const other = pk === "mark" ? "nikita" : "mark";
        const p = st.people && st.people[other];
        if (!inv || !inv.q || !p || !p.confirmed) return fallback();
        const first = String(p.name || "").split(" ")[0];
        const lRaw = url.searchParams.get("l") || "en";
        const lang = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(lRaw) ? lRaw : "en";
        // Answer first (Dec 3): when the inviter already answered, the card
        // says so; the answer itself never appears in the picture.
        const ansd = !!(inv.qKey && st.answers && st.answers[inv.qKey] && st.answers[inv.qKey][other] && st.answers[inv.qKey][other].text);
        let strs = ansd ? ["{0} answered this for you", String(inv.q), "Answer yours to see it"] : ["{0} sent you a question", String(inv.q), "One question a day, just for you two"];
        if (lang !== "en") {
          const tr = await Promise.race([uiTranslateBatch(strs, lang), new Promise<string[]>((r) => setTimeout(() => r([]), 5000))]);
          if (tr.length === 3 && tr.every(Boolean)) strs = tr;
        }
        const heading = strs[0].split("{0}").join(first);
        if (![heading, strs[1], strs[2]].every(cardCanDraw)) return fallback();
        const png = await renderInviteCard(heading, strs[1], strs[2]);
        if (!png) return fallback();
        return new Response(png, { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } });
      } catch { return fallback(); }
    }
    // Store-link invites (Mark, Dec 8): the invite message carries an iPhone
    // link (/a/...) and an Android link (/g/...) instead of a page link.
    // Each goes straight to its app store (link-preview robots are sent there
    // too, so the chat shows an App Store / Google Play card), after holding
    // the invite for this network so the app's first open lands in the room.
    // A phone that already has Nearune opens the app (universal links / app
    // links), and inside the app this page forwards straight to the invite.
    const storeInvite = url.pathname.match(/^\/(a|g)\/([a-zA-Z0-9]{1,40})\/([a-zA-Z0-9-]{6,64})\/?$/);
    if (req.method === "GET" && storeInvite) {
      const [, sKind, gRoom0, gToken] = storeInvite;
      const gRoom = gRoom0.toLowerCase();
      const gUa = req.headers.get("user-agent") || "";
      const gIos = /iPhone|iPad|iPod|Macintosh/i.test(gUa) && !/Android/i.test(gUa);
      const gAndroid = /Android/i.test(gUa);
      const appleUrl = Bun.env.APP_STORE_URL || "https://apps.apple.com/app/id6815887440";
      const playUrl = GOOGLE_PLAY_URL + "&referrer=" + encodeURIComponent("utm_source=invite&utm_content=" + gRoom + "." + gToken);
      // The phone's own store wins; otherwise the store the link was for.
      const gStore = gAndroid ? playUrl : gIos ? appleUrl : sKind === "g" ? playUrl : appleUrl;
      const gBot = previewBotName(gUa);
      // Chat preview robots (Mark, Dec 9): show the personal invite card
      // ("Mark sent you a question" with the question) again, not a plain
      // store card. The /j/ page builds that card and logs the preview.
      // People who tap still go to the app or their store below.
      if (gBot) return new Response(null, { status: 302, headers: { location: "/j/" + gRoom + "/" + gToken, "cache-control": "no-store" } });
      // Computers (Mark, Dec 10): a Windows, Linux or ChromeOS browser can't
      // install the phone app, so it goes to the web invite page, which loads
      // the room in the browser like before the store links. A Mac is handled
      // on the store page itself (see buildStoreTapPage), because an iPad in
      // desktop mode sends a Mac user agent too.
      if (!gIos && !gAndroid && /Windows|Linux|CrOS|X11/i.test(gUa)) return new Response(null, { status: 302, headers: { location: "/j/" + gRoom + "/" + gToken, "cache-control": "no-store" } });
      if (!(await roomExists(gRoom))) return new Response(null, { status: 302, headers: { location: gStore } });
      const gState = await loadState(gRoom);
      let gWho: PersonKey | null = null;
      for (const k of ["mark", "nikita"] as PersonKey[]) {
        const pi = gState.pendingInvite && gState.pendingInvite[k];
        if (pi && pi.token === gToken && inviteLive(pi)) gWho = k;
      }
      // A link someone already joined with (Mark, Dec 10) still works: it takes
      // that person back into the room (new phone, reinstall), see /j/ below.
      const gUsedWho = gWho ? null : usedInviteWho(gState, gToken);
      // Expired link: the invite page explains it.
      if (!gWho && !gUsedWho) return new Response(null, { status: 302, headers: { location: "/j/" + gRoom + "/" + gToken } });
      const gPerson = (gWho || gUsedWho) as PersonKey;
      const gDest = gUsedWho ? "/r/" + gRoom + "/?viewer=" + gUsedWho : "/r/" + gRoom + "/?invite=" + gWho + "&token=" + gToken;
      try {
        if (gUsedWho) console.log("[invite-reenter] room=" + gRoom + " who=" + gUsedWho + " via=store-link \"" + inviteDevice(gUa) + "\"");
        else notifyInviteEvent(gRoom, "opened", gState, inviteDevice(gUa) + ", " + (sKind === "a" ? "iPhone" : "Android") + " store link");
        const dk = deferredKey(clientIp(req, server)); const prev: any = deferredInvites.get(dk);
        deferredInvites.set(dk, { dest: gDest, at: Date.now(), ...(prev && prev.dest === gDest && prev.ans ? { ans: prev.ans } : {}) } as any); saveDeferredSoon();
        noteDeferredDetails(dk, clientIp(req, server), req, gDest);
        if (!gUsedWho) console.log("[invite-event] room=" + gRoom + " step=store \"" + inviteDevice(gUa) + "\"");
      } catch {}
      const gIntent = "intent://" + new URL(publicOrigin).host + "/j/" + gRoom + "/" + gToken + "#Intent;scheme=https;package=com.nearune.app;S.browser_fallback_url=" + encodeURIComponent(playUrl) + ";end";
      // One tap before the store (Mark, Dec 9): the tap copies the invite, so
      // when the app's first open can't match this network its "Paste your
      // invite link" box has it. Friends who opened the link and then made
      // their own room instead (Dec 9) never reached the invite.
      const gInvKey: PersonKey = gPerson === "mark" ? "nikita" : "mark";
      const gInviter = String((((gState as any).people || {})[gInvKey] || {}).name || "").trim() || "Someone";
      let gLang = "en";
      try {
        const gInv: any = gState.pendingInvite && gState.pendingInvite[gPerson];
        const chosen = gInv && gInv.lang ? langCodeForName(String(gInv.lang)) : null;
        const al = (req.headers.get("accept-language") || "").split(",")[0].trim().toLowerCase();
        const pick = (chosen || (/^[a-z]{2,3}(-[a-z0-9]{2,4})?$/.test(al) ? al : "en")).toLowerCase();
        const base = pick.split("-")[0];
        gLang = /^(gib|tlh)$/.test(base) ? "en" : base === "zh" ? pick : base === "pt" ? (pick === "pt-pt" ? "pt-PT" : "pt") : base;
      } catch {}
      const gTr: Record<string, string> = {};
      if (!/^en\b/.test(gLang)) {
        await Promise.race([
          uiTranslateBatch(STORE_TAP_STRINGS, gLang).then((outs) => {
            STORE_TAP_STRINGS.forEach((en, i) => { const out = outs[i]; if (out && out !== en && (!en.includes("{0}") || out.includes("{0}"))) gTr[en] = out; });
          }).catch(() => {}),
          new Promise((r) => setTimeout(r, 2500)),
        ]);
      }
      const gHtml = buildStoreTapPage({ inviter: gInviter, roomId: gRoom, dest: gDest, store: gStore, apple: appleUrl, play: playUrl, intent: gIntent, copyText: "Nearune invite: " + publicOrigin + "/j/" + gRoom + "/" + gToken, web: "/j/" + gRoom + "/" + gToken, tr: gTr, lang: gLang });
      return new Response(gHtml, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
    }

    const shortInvite = url.pathname.match(/^\/j\/([a-zA-Z0-9]{1,40})\/([a-zA-Z0-9-]{6,64})\/?$/);
    if (req.method === "GET" && shortInvite) {
      const [, sRoom, sToken] = shortInvite;
      if (!(await roomExists(sRoom))) return new Response(null, { status: 302, headers: { location: "/new?notfound=1" } });
      const sState = await loadState(sRoom);
      let sWho = "";
      for (const k of ["mark", "nikita"] as const) {
        if (sState.pendingInvite && sState.pendingInvite[k] && sState.pendingInvite[k]!.token === sToken && inviteLive(sState.pendingInvite[k]!)) sWho = k;
      }
      // A link someone already joined with keeps working forever (Mark, Dec 10):
      // it takes that person straight back into their room, in a browser or in
      // the app, with no form. Link-preview bots still get the normal page.
      const sUsedWho = sWho ? null : usedInviteWho(sState, sToken);
      if (sUsedWho && !previewBotName(req.headers.get("user-agent") || "")) {
        const sUa = req.headers.get("user-agent") || "";
        console.log("[invite-reenter] room=" + sRoom + " who=" + sUsedWho + " via=link \"" + inviteDevice(sUa) + "\"");
        return new Response(null, { status: 302, headers: { location: "/r/" + sRoom + "/?viewer=" + sUsedWho, "cache-control": "no-store" } });
      }
      const dest = "/r/" + sRoom + "/" + (sWho ? "?invite=" + sWho + "&token=" + sToken : "");
      // An old link (Mark, Dec 1): say it expired and offer "Let them know",
      // unless that person already joined (then the room just opens).
      let sExpiredWho: PersonKey | "" = "";
      if (!sWho) {
        for (const k of ["mark", "nikita"] as const) {
          const pi = sState.pendingInvite && sState.pendingInvite[k];
          const ex = sState.expiredInvites && sState.expiredInvites[sToken];
          if (((pi && pi.token === sToken) || (ex && ex.who === k)) && !(sState.people && sState.people[k] && sState.people[k]!.confirmed)) sExpiredWho = k;
        }
      }
      try {
        const jUa = req.headers.get("user-agent") || "";
        const bot = previewBotName(jUa);
        if (bot) notifyInviteEvent(sRoom, "preview", sState, bot);
        else notifyInviteEvent(sRoom, "opened", sState, inviteDevice(jUa) + (sWho ? "" : ", link had expired"));
        // Hold the invite for this phone's network as soon as a person opens
        // the link (not only when they tap a store badge). Nov 26: an invited
        // friend opened the link in Chrome, went and installed the app on
        // their own, and the app had nothing to send them to, so they
        // started a new room instead of joining.
        // Opening the link again keeps an answer already held for this same invite.
        if (!bot && sWho) { const dk0 = deferredKey(clientIp(req, server)); const prev: any = deferredInvites.get(dk0); deferredInvites.set(dk0, { dest, at: Date.now(), ...(prev && prev.dest === dest && prev.ans ? { ans: prev.ans } : {}) } as any); saveDeferredSoon(); noteDeferredDetails(dk0, clientIp(req, server), req, dest); }
      } catch {}
      // The inviter's first name is shown on the landing page and in the link
      // preview ("Mark invited you to Nearune").
      const sOther = sWho === "mark" ? "nikita" : "mark";
      const sInviter = sState.people && sState.people[sOther] && sState.people[sOther]!.confirmed ? sState.people[sOther]!.name : "";
      // A peek at the room: the inviter's city and clock, today's question,
      // and whether they've already answered it.
      const sInv = sWho ? sState.pendingInvite![sWho as PersonKey]! : null;
      const sToday = todayKeyFor(sState);
      const sP = sState.people && sState.people[sOther];
      // Answered = the inviter answered the very question in the invite (its
      // day), which is what the friend answers on the invite page (Dec 3).
      const sQKey = sInv && sInv.qKey ? sInv.qKey : sToday;
      const sAnswered = !!(sState.answers && sState.answers[sQKey] && (sState.answers[sQKey] as any)[sOther] && (sState.answers[sQKey] as any)[sOther].text);
      const preview = sInv && sInv.q && sP && sP.confirmed
        ? { question: sInv.q, qKey: sQKey, isToday: sInv.qKey === sToday, city: effectiveLocation(sP as any, sToday) || "", tz: sP.tz || "", answered: sAnswered }
        : null;
      // Shown in the recipient's language: their browser's language when a
      // person opens it, or the inviter's language for the chat app's
      // preview card (the robot that builds the card has no language).
      let iLang = "en";
      try {
        const jUa2 = req.headers.get("user-agent") || "";
        const al = previewBotName(jUa2) ? "" : (req.headers.get("accept-language") || "").split(",")[0].trim().toLowerCase();
        const fromInviter = sP && (sP as any).language ? langCodeForName(String((sP as any).language)) : null;
        // The language the inviter picked for this invite wins; otherwise the
        // visitor's browser language, then the inviter's own language.
        const chosen = sInv && (sInv as any).lang ? langCodeForName(String((sInv as any).lang)) : null;
        const pick = chosen || (al && /^[a-z]{2,3}(-[a-z0-9]{2,4})?$/.test(al) ? al : (fromInviter || "en"));
        iLang = /^(gib|tlh)$/.test(pick) ? "en" : pick;
      } catch {}
      const iTr: Record<string, string> = {};
      if (!/^en\b/.test(iLang)) {
        const want = INVITE_STRINGS.concat(preview && preview.question ? [preview.question] : []);
        const base0 = iLang.split("-")[0];
        // Plain language code ("fr", not "fr-ma") so every visitor shares the
        // same cached translations; Chinese and Portuguese keep their variant.
        iLang = base0 === "zh" || base0 === "pt" ? iLang : base0;
        // Portuguese from a phone in Portugal reads European Portuguese.
        if (iLang === "pt") {
          const place = await Promise.race([approxCity(clientIp(req, server)).catch(() => ""), new Promise<string>((r) => setTimeout(() => r(""), 1200))]);
          if (/Portugal$/i.test(place)) iLang = "pt-PT";
        }
        if (iLang === "pt-pt") iLang = "pt-PT";
        if (iLang === "pt-br") iLang = "pt";
        // App wording via Claude with the glossary (kept for good, so it's
        // instant after the first visitor). Wait at most ~4s; anything not
        // back by then stays in English. Lines that lost the name slot are
        // never used (uiTranslateBatch hands back English for those).
        await Promise.race([
          uiTranslateBatch(want, iLang).then((outs) => {
            want.forEach((en, i) => { const out = outs[i]; if (out && out !== en && (!en.includes("{0}") || out.includes("{0}"))) iTr[en] = out; });
          }).catch(() => {}),
          new Promise((r) => setTimeout(r, 4000)),
        ]);
      }
      console.log("[invite-page] room=" + sRoom + " lang=" + iLang + " translated=" + Object.keys(iTr).length);
      if (sExpiredWho) {
        const exOther = sExpiredWho === "mark" ? "nikita" : "mark";
        const exName = String((sState.people && sState.people[exOther] && sState.people[exOther]!.name) || "").split(" ")[0];
        return new Response(buildExpiredInvitePage({ inviter: exName, roomId: sRoom, token: sToken, tr: iTr, lang: Object.keys(iTr).length ? iLang : "en" }), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
      }
      const ogLang = Object.keys(iTr).length ? iLang : "en";
      const ogImage = preview && sWho ? publicOrigin + "/og/invite/" + sRoom + "/" + sToken + ".png" + (ogLang !== "en" ? "?l=" + encodeURIComponent(ogLang) : "") : "";
      return new Response(buildInvitePage({ origin: publicOrigin, inviter: sInviter, roomId: sRoom, dest, preview, tr: iTr, lang: ogLang, ogImage }), {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
      });
    }
    const roomPrefix = roomId ? "/r/" + roomId : "";
    const HOUR = 60 * 60 * 1000;

    // Deferred invite: someone opens an invite link in Safari, taps the App
    // Store badge, installs Nearune, then opens the app — which starts on the
    // home screen with no idea which room they were invited to. When the badge
    // is tapped we hold the invite for 48 hours against the visitor's network
    // address (memory only, never saved), and a brand-new install on the same
    // network asks once for it and goes straight to the invite.
    if (req.method === "POST" && url.pathname === "/api/deferred-invite") {
      if (!rateLimit("deferred-set:" + clientIp(req, server), 20, HOUR)) return json({ ok: false }, { status: 429 });
      const db = await readJson(req);
      const dest = typeof db?.dest === "string" ? db.dest : "";
      // an invite still to accept, or (after joining in the browser) the room itself with who they are in it
      if (!/^\/r\/[a-z0-9]{1,40}\/\?invite=(mark|nikita)&token=[a-zA-Z0-9-]{6,64}$/.test(dest) && !/^\/r\/[a-z0-9]{1,40}\/\?viewer=(mark|nikita)$/.test(dest)) return json({ ok: false }, { status: 400 });
      // The answer they typed on the invite page, so the app can save it after they join.
      const ansText = typeof db?.ans?.text === "string" ? db.ans.text.trim().slice(0, 2000) : "";
      const ansKey = typeof db?.ans?.qKey === "string" && /^\d{4}-\d{2}-\d{2}$/.test(db.ans.qKey) ? db.ans.qKey : "";
      deferredInvites.set(deferredKey(clientIp(req, server)), { dest, at: Date.now(), ...(ansText ? { ans: { text: ansText, qKey: ansKey } } : {}) } as any);
      noteDeferredDetails(deferredKey(clientIp(req, server)), clientIp(req, server), req, dest);
      saveDeferredSoon();
      return json({ ok: true });
    }
    if (req.method === "GET" && url.pathname === "/api/deferred-invite") {
      if (!rateLimit("deferred-get:" + clientIp(req, server), 30, HOUR)) return json({ dest: null });
      const dk = deferredKey(clientIp(req, server));
      const hit = deferredInvites.get(dk);
      if (hit && Date.now() - hit.at < 48 * HOUR) {
        deferredInvites.delete(dk); saveDeferredSoon();
        // The Nov 26 fix in action: someone installed the app after opening an
        // invite and the app is taking them straight into that room.
        const dm = hit.dest.match(/^\/r\/([a-z0-9]+)\//);
        if (dm) {
          loadState(dm[1]).then((dst: any) => {
            const ppl = (dst && dst.people) || {};
            const ik = (["mark", "nikita"] as const).find((p) => ppl[p] && ppl[p].confirmed && !(dst.pendingInvite && dst.pendingInvite[p]));
            const inviter = ik ? String(ppl[ik].name || "Someone") : "Someone";
            slackPost(":white_check_mark: FIX WORKED: an invited friend installed the app and it opened straight into " + inviter + "'s room (room " + dm[1] + "), instead of a new room.", "fix-worked");
          }).catch(() => {});
        }
        return json({ dest: hit.dest, ...((hit as any).ans ? { ans: (hit as any).ans } : {}) });
      }
      // No invite for this network (Private Relay, Wi-Fi vs cellular, a
      // carrier routing far away). If exactly one invite was tapped in this
      // country in the last 6 hours, the app asks "Are you joining X's room?"
      // and only goes in when they say yes. Two or more: no guess, they get
      // Paste / room code instead.
      const dDev = JSON.stringify(inviteDevice(req.headers.get("user-agent") || ""));
      const myCc = await Promise.race([approxCountry(clientIp(req, server), req).catch(() => ""), new Promise<string>((r) => setTimeout(() => r(""), 3500))]);
      const mCut = Date.now() - 6 * HOUR;
      const cands = myCc ? [...deferredInvites.values()].filter((v: any) => v.at > mCut && v.cc === myCc && v.id && v.inviter && /\?invite=/.test(v.dest)) : [];
      if (cands.length === 1) {
        const c: any = cands[0];
        console.log("[deferred-invite] maybe room=" + ((c.dest.match(/^\/r\/([a-z0-9]+)\//) || [])[1] || "?") + " cc=" + myCc + " " + dDev);
        return json({ dest: null, maybe: { id: c.id, inviter: c.inviter } });
      }
      // Not always a miss (most new installs weren't invited), but one right after a store-link tap is.
      console.log("[deferred-invite] none cc=" + (myCc || "?") + " candidates=" + cands.length + " " + dDev);
      return json({ dest: null });
    }
    // The answer to "Are you joining X's room?": yes hands over that invite
    // (once); no is only logged, and the invite stays for its real friend.
    if (req.method === "POST" && (url.pathname === "/api/deferred-invite/confirm" || url.pathname === "/api/deferred-invite/decline")) {
      if (!rateLimit("deferred-confirm:" + clientIp(req, server), 10, HOUR)) return json({ dest: null }, { status: 429 });
      const cb = await readJson(req);
      const cid = typeof cb?.id === "string" ? cb.id : "";
      let cKey = "", cHit: any = null;
      if (cid) for (const [k, v] of deferredInvites) if ((v as any).id === cid && Date.now() - v.at < 6 * HOUR) { cKey = k; cHit = v; }
      const cRoom = cHit ? ((cHit.dest.match(/^\/r\/([a-z0-9]+)\//) || [])[1] || "?") : "";
      if (url.pathname.endsWith("/decline")) {
        if (cHit) console.log("[deferred-invite] declined room=" + cRoom);
        return json({ ok: true });
      }
      if (!cHit) return json({ dest: null });
      deferredInvites.delete(cKey); saveDeferredSoon();
      console.log("[deferred-invite] confirmed room=" + cRoom);
      slackPost(":white_check_mark: FIX WORKED (asked): a new install answered yes to \"Are you joining " + (cHit.inviter || "their") + "'s room?\" and went into room " + cRoom + ".", "fix-worked");
      return json({ dest: cHit.dest, ...(cHit.ans ? { ans: cHit.ans } : {}) });
    }

    // Typing a room code on the Join screen: if that room is waiting for a
    // partner, go straight to its invite (name, city, language); otherwise
    // just open the room. A made-up code goes back with "not found".
    if (req.method === "GET" && url.pathname === "/api/join-code") {
      if (!rateLimit("join-code:" + clientIp(req, server), 30, HOUR)) return json({ error: "rate_limited" }, { status: 429 });
      const jc = (url.searchParams.get("code") || "").trim().toLowerCase();
      if (!/^[a-z0-9]{4,40}$/.test(jc) || !(await roomExists(jc))) return json({ dest: "/new?notfound=1" });
      const jst = await loadState(jc);
      if (jst.origin !== "friend") {
        for (const k of ["mark", "nikita"] as const) {
          const inv = jst.pendingInvite && jst.pendingInvite[k];
          if (inv && inv.token && inviteLive(inv) && !(jst.people && jst.people[k] && jst.people[k]!.confirmed)) return json({ dest: "/j/" + jc + "/" + inv.token });
        }
      }
      return json({ dest: "/r/" + jc + "/" });
    }

    if (req.method === "GET" && url.pathname === "/api/music-preview") {
      if (!rateLimit("music-preview:" + clientIp(req, server), 120, HOUR)) return json({ error: "rate_limited" }, { status: 429 });
      const clip = await previewClip(url.searchParams.get("t") || "", url.searchParams.get("a") || "", { id: url.searchParams.get("i") || "", cc: url.searchParams.get("c") || "" });
      if (!clip) return json({ error: "no_preview" }, { status: 404 });
      return new Response(clip.bytes, { headers: { "content-type": clip.type, "cache-control": "public, max-age=3600", "accept-ranges": "none" } });
    }

    // Approximate city from the visitor's internet connection, used only to
    // fill in the sign-up form's city box ahead of time (they can change it).
    // Nothing is stored. Looked up with ipapi.co; any failure returns empty.
    if (req.method === "GET" && url.pathname === "/api/ip-city") {
      if (!rateLimit("ip-city:" + clientIp(req, server), 20, HOUR)) return json({ label: "" });
      return json({ label: await approxCity(clientIp(req, server)) });
    }

    if (req.method === "POST" && url.pathname === "/api/create-room") {
      // Caps how many fresh rooms one visitor can spin up — a real couple
      // needs one, ever.
      if (!rateLimit("create-room:" + clientIp(req, server), 5, HOUR)) {
        return json({ error: "rate_limited" }, { status: 429 });
      }
      // Guardrail: a manual kill switch only (REGISTRATIONS_PAUSED=1). The daily
      // room cap was removed (Mark, Dec 9): no limit on new rooms per day.
      // Existing rooms and invited partners joining them are never blocked.
      const waitMsg = "Nearune is getting a lot of love today, and we're working to catch up before welcoming more new rooms. Please check back tomorrow — we'd love to have you!";
      if (Bun.env.REGISTRATIONS_PAUSED === "1" || Bun.env.REGISTRATIONS_PAUSED === "true") {
        return json({ error: "registrations_paused", message: waitMsg }, { status: 503 });
      }
      // Optional room name from the first partner ("Our Sky" -> oursky, or oursky47 if taken).
      // Screened like any other user text; only an explicit block refuses it.
      const reqBody = await readJson(req);
      const rawName = typeof reqBody?.name === "string" ? reqBody.name.trim().slice(0, 40) : "";
      let useName = "";
      if (rawName) {
        const verdict = await moderateContent({ text: rawName });
        console.log("[room-name] \"" + rawName + "\" screening=" + verdict);
        if (verdict === "blocked") return json({ error: "inappropriate_name" }, { status: 400 });
        // Only an explicit BLOCK refuses the name. If screening is down or gave
        // no clear answer, still honor the name — it only becomes this room's
        // own link, so a failed check shouldn't silently swap in random words.
        useName = rawName;
      }
      // Coarse hint about who made the room (no IP stored): device, app vs web,
      // browser language. Lets the admin tell a real visitor from a test.
      const ua = req.headers.get("user-agent") || "";
      const device = /iPad/i.test(ua) ? "iPad" : /iPhone|iPod/i.test(ua) ? "iPhone" : /Android/i.test(ua) ? "Android" : /Windows/i.test(ua) ? "Windows" : /Macintosh|Mac OS X/i.test(ua) ? "Mac" : /Linux/i.test(ua) ? "Linux" : "other";
      // The Android app runs in Android's WebView, whose user agent also says Chrome and Safari but adds "; wv)" — that
    // marked every Android app user as "Android web". (Facebook and Instagram's own browsers are WebViews too: still web.)
    const kind = /; ?wv\)/.test(ua) && !/Instagram|FBAN|FBAV|FB_IAB|WhatsApp|Line\//i.test(ua) ? "app" : /Safari\//.test(ua) || /Chrome\//.test(ua) || /Firefox\//.test(ua) ? "web" : "app";
      const lang = (req.headers.get("accept-language") || "").split(",")[0].trim().slice(0, 12) || "?";
      const via = device + " " + kind + " " + lang;
      // One room at a time: if this same phone (same network address and
      // browser) made a room in the last 30 minutes and nobody has signed up
      // in it yet, send them back to that room instead of making another.
      // Double taps, going back and tapping again, and reopening the app were
      // creating 3-5 empty rooms per person. Only the hashed pair is kept,
      // in memory, never the address itself.
      const devKey = new Bun.CryptoHasher("sha256").update(clientIp(req, server) + "|" + ua).digest("hex").slice(0, 32);
      const prior = recentRoomByDevice.get(devKey);
      if (!useName && prior && Date.now() - prior.at < 30 * 60 * 1000) {
        try {
          const pst = await loadState(prior.id);
          const signed = Object.values(pst.people || {}).some((p: any) => p && p.name);
          if (!pst.closed && !signed) {
            console.log("[room-reused] " + prior.id + " via " + via + " (same phone, still empty)");
            return json({ roomId: prior.id, reused: true });
          }
        } catch {}
      }
      const id = await createRoom(useName, via, useName || undefined);
      // Started from a Make a friend room's "Start a room with them" (admin funnel).
      if (reqBody?.from === "streak" || reqBody?.from === "line") { const fr = reqBody.from; await saveState(id, (s) => { (s as any).fromFriendRoom = fr; }); }
      recentRoomByDevice.set(devKey, { id, at: Date.now() });
      if (recentRoomByDevice.size > 5000) { const cut = Date.now() - 30 * 60 * 1000; for (const [k, v] of recentRoomByDevice) if (v.at < cut) recentRoomByDevice.delete(k); }
      // Not counted as a room yet: it only becomes one (gets a number, shows
      // on the admin page, counts toward the daily cap) once someone signs
      // up in it. Abandoned ones are removed after 24 hours.
      console.log("[room-created] " + id + " via " + via + " (waiting for sign-up)");
      return json({ roomId: id });
    }

    // "My rooms": the opening page. The room list lives on the device itself.
    if (req.method === "GET" && url.pathname === "/home") {
      return new Response(buildHomePage(), {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
      });
    }

    // Make a friend: anonymous matching with the next person who taps it.
    if (req.method === "POST" && url.pathname === "/api/friend/join") {
      if (!rateLimit("friend-join:" + clientIp(req, server), 8, HOUR)) return json({ error: "rate_limited" }, { status: 429 });
      const fb = await readJson(req);
      const device = typeof fb?.device === "string" ? fb.device : "";
      if (!/^[A-Za-z0-9]{16,64}$/.test(device)) return json({ error: "invalid" }, { status: 400 });
      if (fb?.adult !== true) return json({ error: "adult_required" }, { status: 400 });
      if (Bun.env.REGISTRATIONS_PAUSED === "1" || Bun.env.REGISTRATIONS_PAUSED === "true") {
        return json({ error: "registrations_paused" }, { status: 503 });
      }
      // Name, city and language (from the Make a friend sheet) so the room is
      // created with this person already signed up.
      let profile: FriendProfile | undefined;
      const fp = fb?.profile;
      if (fp && typeof fp === "object") {
        const pName = typeof fp.name === "string" ? fp.name.trim().slice(0, 80) : "";
        const pLoc = typeof fp.location === "string" ? fp.location.trim().slice(0, 80) : "";
        const pLang = typeof fp.language === "string" ? fp.language.trim().slice(0, 40) : "";
        const pTz = typeof fp.tz === "string" ? fp.tz.trim().slice(0, 60) : "";
        if (!pName || !pLoc || !pLang) return json({ error: "profile_required" }, { status: 400 });
        const pBlocked = await isBlockedLocation(pLoc);
        if (pBlocked) return json({ error: "region_unavailable", country: pBlocked }, { status: 403 });
        if (!(await isCityLevelLocation(pLoc))) return json({ error: "city_required" }, { status: 400 });
        flagIfFar(clientIp(req, server), pLoc, pName, "", "signed up for Make a friend");
        const resolvedTz = await resolveTimezoneFromLocation(pLoc);
        profile = { name: pName, location: pLoc, language: pLang, ...((resolvedTz || pTz) ? { tz: resolvedTz || pTz } : {}) };
      }
      const fr = await friendJoin(device, profile);
      console.log("[friend] join status=" + fr.status + (fr.status === "matched" ? " room=" + fr.roomId + " signedUp=" + fr.signedUp : fr.roomId ? " room=" + fr.roomId : "") + (profile ? " withProfile" : ""));
      if (fr.status === "matched" && fr.roomId) {
        loadState(fr.roomId).then((ms: any) => {
          const ns = (["mark", "nikita"] as const).map((k) => ms && ms.people && ms.people[k]).filter(Boolean).map((p: any) => String(p.name || "?") + (p.location ? " (" + p.location + ")" : ""));
          slackFunnel("MATCHED", ":handshake: *Make a friend match:* " + (ns.length ? ns.join(" + ") : "two people") + " · room " + fr.roomId + " · " + nowPT());
        }).catch(() => {});
      }
      return json(fr);
    }
    // In-app tip completed (Apple handles the payment; this is only a log line
    // so tips show up in the server logs). No personal data.
    // Anonymous new-user funnel step (random device ID + step name only).
    if (req.method === "POST" && url.pathname === "/api/journey") {
      if (!rateLimit("funnel:" + clientIp(req, server), 400, HOUR)) return json({ ok: true });
      const fb2 = await readJson(req);
      if (fb2 && (fb2.step === "lp_view" || fb2.step === "lp_tap" || fb2.step === "lp_play")) {
        const lpPage = fb2.page === "military" ? "military" : fb2.page === "get" ? "get" : fb2.page === "get (new)" ? "get (new)" : "";
        const lpSrc = typeof fb2.source === "string" ? fb2.source.toLowerCase().replace(/[^a-z0-9 ._()-]/g, "").slice(0, 40) || "direct" : "direct";
        if (lpPage && (await isCrawlerVisit(req, clientIp(req, server)))) {
          console.log("[landing-crawler] skipped " + fb2.step + " /" + lpPage + " from " + lpSrc);
          return json({ ok: true });
        }
        if (lpPage) await recordLanding(lpPage, lpSrc, fb2.step === "lp_view" ? "view" : fb2.step === "lp_play" ? "play" : "tap");
        if (lpPage && (fb2.step === "lp_tap" || fb2.step === "lp_play")) {
          const uaT = req.headers.get("user-agent") || "";
          const devT = /iPhone|iPad/.test(uaT) ? "iPhone" : /Android/.test(uaT) ? "Android" : /Windows|Macintosh|Linux/.test(uaT) ? "computer" : "device";
          slackFunnel("STORETAP", ":arrow_down: Tapped " + (fb2.step === "lp_play" ? "Google Play" : "App Store") + " on /" + lpPage + " (from " + lpSrc + ", " + devT + ") · " + nowPT());
        }
        if (lpPage && fb2.step === "lp_view") {
          const ua0 = req.headers.get("user-agent") || "";
          const dev0 = /iPhone|iPad/.test(ua0) ? "iPhone" : /Android/.test(ua0) ? "Android" : /Windows|Macintosh|Linux/.test(ua0) ? "computer" : "device";
          const where0 = await approxCity(clientIp(req, server)).catch(() => "");
          slackFunnel("LANDING", ":eyes: Landing page view: /" + lpPage + " from " + lpSrc + " on " + dev0 + (where0 ? " near " + where0 : "") + " · " + nowPT());
        }
        return json({ ok: true });
      }
      if (fb2 && fb2.step === "time" && isValidFunnelDevice(fb2.device)) {
        const secs = Math.max(0, Math.min(600, Math.round(Number(fb2.seconds) || 0)));
        if (secs > 0) await recordTime(fb2.device, secs, fb2.platform === "app" ? "app" : "web");
        return json({ ok: true });
      }
      if (fb2 && isValidFunnelDevice(fb2.device) && isFunnelStep(fb2.step)) {
        const firstApp = await recordFunnel(fb2.device, fb2.step, fb2.platform === "app" ? "app" : "web", fb2.existing === true);
        if (firstApp) {
          const ua1 = req.headers.get("user-agent") || "";
          const dev1 = /iPhone|iPad/.test(ua1) ? "iPhone" : /Android/.test(ua1) ? "Android" : "phone";
          const where1 = await approxCity(clientIp(req, server)).catch(() => "");
          slackFunnel("DOWNLOAD", ":iphone: New download: Nearune opened for the first time on " + (dev1 === "phone" ? "a " : "an ") + dev1 + (where1 ? " near " + where1 : "") + " · " + nowPT());
        }
      }
      return json({ ok: true });
    }
    // Which button the invited person tapped on the invite page (see notifyInviteEvent).
    if (req.method === "POST" && url.pathname === "/api/invite-event") {
      if (!rateLimit("invite-event:" + clientIp(req, server), 60, HOUR)) return json({ ok: true });
      const ie = await readJson(req);
      const ieRoom = typeof ie?.room === "string" && /^[a-zA-Z0-9]{1,40}$/.test(ie.room) ? ie.room : "";
      // "form" (the join form showed), "join_tap" (tapped Join), "store_tap"
      // (tapped Get Nearune on the store-link page), "browser_fallback_tap"
      // (tapped Join here in your browser instead), "pasted" (the app's
      // Paste your invite link found it) and "seen" (a person's screen showed
      // the invite) go to the log only, not Slack, so drop-off along the way
      // can be measured. Any of them means the invite has been opened.
      if (ieRoom && (ie?.step === "form" || ie?.step === "join_tap" || ie?.step === "store_tap" || ie?.step === "browser_fallback_tap" || ie?.step === "pasted" || ie?.step === "seen") && (await roomExists(ieRoom))) {
        markInviteOpened(ieRoom).catch(() => {});
        // Which store badge was tapped on the store-link page, if it was one.
        const ieBadge = ie.step === "store_tap" && ie.store === "apple" ? "App Store badge" : ie.step === "store_tap" && ie.store === "google" ? "Google Play badge" : "";
        const lk = ieRoom + "|" + ie.step + (ieBadge ? "|" + ieBadge : "");
        if (Date.now() - (inviteEventSent.get(lk) || 0) > 20 * 60 * 1000) {
          inviteEventSent.set(lk, Date.now());
          console.log("[invite-event] room=" + ieRoom + " step=" + ie.step + " " + JSON.stringify(inviteDevice(req.headers.get("user-agent") || "") + (ieBadge ? ", " + ieBadge : "")));
        }
        return json({ ok: true });
      }
      const ieStep = ie?.step === "store" || ie?.step === "accept" || ie?.step === "web" ? ie.step : "";
      if (ieRoom && ieStep && (await roomExists(ieRoom))) {
        const ieState = await loadState(ieRoom);
        notifyInviteEvent(ieRoom, ieStep, ieState, inviteDevice(req.headers.get("user-agent") || ""));
      }
      return json({ ok: true });
    }
    // The rooms screen sent someone back to their own waiting room instead of
    // making another one (see createRoomNow in home-page.ts). Log only.
    if (req.method === "POST" && url.pathname === "/api/room-reused") {
      if (!rateLimit("room-reused:" + clientIp(req, server), 60, HOUR)) return json({ ok: true });
      const rb = await readJson(req);
      const rid = typeof rb?.roomId === "string" && /^[a-z0-9]{1,40}$/.test(rb.roomId) ? rb.roomId : "";
      const from = rb?.from === "waiting room choice" ? "waiting room choice" : "rooms screen";
      if (rid && (await roomExists(rid))) console.log("[room-reused] " + rid + " (own waiting room, from " + from + ")");
      return json({ ok: true });
    }
    if (req.method === "POST" && url.pathname === "/api/tip-log") {
      if (!rateLimit("tip-log:" + clientIp(req, server), 20, HOUR)) return json({ ok: true });
      const tb = await readJson(req);
      const product = typeof tb?.product === "string" ? tb.product.replace(/[^a-z0-9._]/gi, "").slice(0, 60) : "";
      console.log("[tip] in-app tip " + (product || "unknown"));
      return json({ ok: true });
    }
    // One new friend at a time: whether this device can make another friend
    // now, or which room to answer in first (rooms screen asks before the form).
    if (req.method === "GET" && url.pathname === "/api/friend/check") {
      if (!rateLimit("friend-check:" + clientIp(req, server), 300, HOUR)) return json({ busy: false });
      const dv = url.searchParams.get("device") || "";
      if (!/^[A-Za-z0-9]{16,64}$/.test(dv)) return json({ busy: false });
      const gt = await friendGate(dv);
      if (gt.busy) console.log("[friend] answer-first shown room=" + gt.roomId);
      return json(gt);
    }
    if (req.method === "GET" && url.pathname === "/api/friend/status") {
      if (!rateLimit("friend-status:" + clientIp(req, server), 900, HOUR)) return json({ error: "rate_limited" }, { status: 429 });
      const t = url.searchParams.get("ticket") || "";
      if (!/^[a-f0-9]{24}$/.test(t)) return json({ status: "none" });
      return json(await friendStatus(t));
    }
    if (req.method === "POST" && url.pathname === "/api/friend/push") {
      if (!rateLimit("friend-push:" + clientIp(req, server), 30, HOUR)) return json({ error: "rate_limited" }, { status: 429 });
      const pb = await readJson(req);
      const t = typeof pb?.ticket === "string" ? pb.ticket : "";
      const sub = pb?.subscription;
      const kind = sub && (sub.kind === "fcm" ? "fcm" : sub.kind === "apns" ? "apns" : "");
      if (!/^[a-f0-9]{24}$/.test(t) || !kind || typeof sub.token !== "string" || !sub.token || sub.token.length > 4096) return json({ error: "invalid" }, { status: 400 });
      const okp = await friendSetPush(t, { kind: kind as "apns" | "fcm", token: sub.token });
      return json({ ok: okp });
    }
    if (req.method === "POST" && url.pathname === "/api/friend/cancel") {
      const cb = await readJson(req);
      const t = typeof cb?.ticket === "string" ? cb.ticket : "";
      if (/^[a-f0-9]{24}$/.test(t)) await friendCancel(t);
      return json({ ok: true });
    }

    if (req.method === "GET" && url.pathname === "/new") {
      return new Response(buildNewRoomPage(), {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
      });
    }

    if (req.method === "GET" && url.pathname === "/recover") {
      return new Response(buildRecoverPage(), {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
      });
    }

    if (req.method === "POST" && url.pathname === "/api/recover-access") {
      const body = await readJson(req);
      const email = typeof body?.email === "string" ? body.email.trim().slice(0, 200) : "";
      // Always answer the same way whether or not the email matches, so this
      // can't be used to probe which addresses are registered.
      const generic = { ok: true };
      if (!isValidEmail(email)) return json(generic);
      if (!rateLimit("recover-ip:" + clientIp(req, server), 10, HOUR) || !rateLimit("recover-email:" + email.toLowerCase(), 3, HOUR)) {
        return json(generic);
      }
      const entries = await lookupEmailIndex(await hashEmail(email));
      if (entries.length > 0) {
        const links = entries
          .map((e) => publicOrigin + (e.roomId ? "/r/" + e.roomId : ""))
          .filter((v, i, arr) => arr.indexOf(v) === i);
        const list = links.map((l) => "<li><a href=\"" + l + "\">" + l + "</a></li>").join("");
        await sendEmail(
          email,
          "Your Nearune link",
          "<p>Here's your Nearune room:</p><ul>" + list + "</ul>" +
            "<p style=\"color:#888;font-size:0.9em\">Didn't request this? You can ignore this email.</p>"
        );
      }
      return json(generic);
    }

    // Short social links for bios and posts: each sends people to /get with
    // tags saying where they came from (see /get's landing stats).
    {
      const SOCIAL: Record<string, string> = { "/ig": "instagram", "/fb": "facebook", "/tt": "tiktok", "/yt": "youtube" };
      const sp = url.pathname.replace(/\/+$/, "").toLowerCase();
      const cm = /^\/c\/([a-z0-9-]{1,30})$/.exec(sp);
      // Shout-out cards (Mark, Nov 28): /share-cards/<kind>.png (square, for
      // Instagram) and <kind>-og.png (Facebook link preview).
      const card = /^\/share-cards\/(first|d3|d7|d30|d100|streak|matched|generic|invite)(-og|-ig)?\.png$/.exec(sp);
      if (req.method === "GET" && card) {
        const f = Bun.file(import.meta.dir + "/share-cards/" + card[1] + (card[2] || "") + ".png");
        if (!(await f.exists())) return new Response("Not found", { status: 404 });
        return new Response(f, { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } });
      }
      // nearune.ai/share?k=<kind>: Facebook reads the preview (title + card
      // image) from here; people are sent on to the download page, tagged.
      if (req.method === "GET" && sp === "/share") {
        const SHARE_TITLES: Record<string, string> = {
          first: "🎉 First question answered, together, on Nearune",
          d3: "🔥 3 days in a row on Nearune", d7: "🔥 7 days in a row on Nearune",
          d30: "🔥 30 days in a row on Nearune. Small habit, big difference.", d100: "🏆 100 days in a row on Nearune",
          streak: "🔥 Answering one question a day together on Nearune", matched: "🤝 Matched with someone new on Nearune",
          generic: "Nearune: one question a day for two people",
        };
        const k0 = url.searchParams.get("k") || "generic";
        const k = SHARE_TITLES[k0] ? k0 : "generic";
        const dest = "/get?utm_source=share&utm_medium=user&utm_campaign=shoutout";
        const img = "https://nearune.ai/share-cards/" + k + "-og.png";
        const ttl = SHARE_TITLES[k]!;
        const desc = "One question a day for two people. Answer in your own words, and hear theirs in your language. Closer only by invite.";
        const html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
          '<title>' + ttl + '</title><meta property="og:type" content="website"><meta property="og:site_name" content="Nearune">' +
          '<meta property="og:title" content="' + ttl.replace(/"/g, "&quot;") + '"><meta property="og:description" content="' + desc + '">' +
          '<meta property="og:image" content="' + img + '"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">' +
          '<meta property="og:url" content="https://nearune.ai/share?k=' + k + '"><meta name="twitter:card" content="summary_large_image">' +
          '<meta http-equiv="refresh" content="0;url=' + dest + '"><script>location.replace(' + JSON.stringify(dest) + ')</script></head>' +
          '<body style="font-family:sans-serif;background:#FFF7EC"><p><a href="' + dest + '">Continue to Nearune</a></p></body></html>';
        console.log("[social-link] /share k=" + k);
        return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
      }
      if (req.method === "GET" && (SOCIAL[sp] || cm)) {
        const q2 = cm
          ? "utm_source=creator-" + cm[1] + "&utm_medium=creator&utm_campaign=social-links"
          : "utm_source=" + SOCIAL[sp] + "&utm_medium=bio&utm_campaign=social-links";
        console.log("[social-link] " + sp);
        return new Response(null, { status: 302, headers: { location: "/get?" + q2, "cache-control": "no-store" } });
      }
    }

    if (req.method === "GET" && (url.pathname === "/military" || url.pathname === "/military/")) {
      return new Response(buildGetPage("military"), {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" },
      });
    }
    // Vicini's "Want something just for two?" (src/vicini-start.ts).
    // /j/start is the same page at an address that opens the Nearune app
    // (nearune.ai/j/* is Nearune's app link on iPhone and Android): with
    // Nearune installed, "just for two" goes straight into the app. /start
    // stays for Vicini versions that still use it.
    if (req.method === "GET" && (url.pathname === "/start" || url.pathname === "/j/start")) {
      return new Response(buildStartPage(), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
    }

    if (req.method === "GET" && (url.pathname === "/get" || url.pathname === "/get/")) {
      return new Response(buildGetPage(), {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" },
      });
    }

    if (req.method === "GET" && url.pathname === "/privacy") {
      return new Response(buildPrivacyPage(), {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
      });
    }

    if (req.method === "GET" && url.pathname === "/support") {
      return new Response(buildSupportPage(), {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
      });
    }

    if (req.method === "GET" && url.pathname === "/terms") {
      return new Response(buildTermsPage(), {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
      });
    }

    if (req.method === "GET" && url.pathname === "/child-safety") {
      return new Response(buildChildSafetyPage(), {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
      });
    }

    if (req.method === "GET" && restPath === "/manifest.json") {
      return new Response(buildManifestJson(roomId), {
        headers: { "content-type": "application/manifest+json", "cache-control": "no-store" },
      });
    }

    if (req.method === "GET" && restPath === "/sw.js") {
      return new Response(buildServiceWorkerJs(), {
        headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "no-store", "service-worker-allowed": "/" },
      });
    }

    // Alba app ↔ Nearune room link (see albalink.ts). Called by the Alba app,
    // not a room page, so these live at /api/alba/* outside any room.
    if (req.method === "POST" && url.pathname.startsWith("/api/alba/")) {
      const ip = clientIp(req, server);
      if (!rateLimit("alba-app:" + ip, 60, 60 * 60 * 1000)) return json({ error: "rate_limited" }, { status: 429 });
      const body = await readJson(req);
      if (url.pathname === "/api/alba/link") {
        if (!rateLimit("alba-link:" + ip, 12, 60 * 60 * 1000)) return json({ error: "rate_limited" }, { status: 429 });
        const r = await linkWithCode(body?.code);
        return r ? json(r) : json({ error: "bad_code" }, { status: 404 });
      }
      if (url.pathname === "/api/alba/song") {
        const r = await saveAlbaSong(body?.token, body?.song);
        return r.ok ? json(r) : json({ error: r.error }, { status: r.status });
      }
      if (url.pathname === "/api/alba/unlink") return json({ ok: await unlinkByToken(body?.token) });
      if (url.pathname === "/api/alba/status") return json(await linkStatus(body?.token));
      return json({ error: "not_found" }, { status: 404 });
    }

    // The room page asks at /r/<room>/api/push-public-key; that was a 404, so
    // turning on reminders in a browser failed (Mark, Dec 2).
    if (req.method === "GET" && (url.pathname === "/api/push-public-key" || restPath === "/api/push-public-key")) {
      return json({ key: vapidPublicKey, configured: pushConfigured });
    }

    if (req.method === "POST" && restPath === "/api/push-subscribe") {
      const body = await readJson(req);
      const who = body && body.who;
      const subscription = body && body.subscription;
      if (!isPerson(who) || !subscription) {
        return json({ error: "invalid" }, { status: 400 });
      }
      if (subscription.kind === "apns" || subscription.kind === "fcm") {
        if (typeof subscription.token !== "string" || !subscription.token) {
          return json({ error: "invalid" }, { status: 400 });
        }
        const nativeKind = subscription.kind === "fcm" ? "fcm" : "apns";
        const ps = await saveState(roomId, (s) => {
          if (!s.pushSubs) s.pushSubs = {};
          s.pushSubs[who] = { kind: nativeKind, token: subscription.token };
        });
        if (ps.friendWaiting) await friendRoomNotify(roomId).catch(() => {});
        return json({ ok: true });
      }
      if (
        typeof subscription.endpoint !== "string" ||
        !subscription.keys ||
        typeof subscription.keys.p256dh !== "string" ||
        typeof subscription.keys.auth !== "string"
      ) {
        return json({ error: "invalid" }, { status: 400 });
      }
      const ws = await saveState(roomId, (s) => {
        if (!s.pushSubs) s.pushSubs = {};
        s.pushSubs[who] = { endpoint: subscription.endpoint, keys: { p256dh: subscription.keys.p256dh, auth: subscription.keys.auth } };
      });
      if (ws.friendWaiting) await friendRoomNotify(roomId).catch(() => {});
      return json({ ok: true });
    }

    if (req.method === "POST" && restPath === "/api/push-unsubscribe") {
      const body = await readJson(req);
      const who = body && body.who;
      if (!isPerson(who)) return json({ error: "invalid" }, { status: 400 });
      await saveState(roomId, (s) => {
        if (s.pushSubs) delete s.pushSubs[who];
      });
      return json({ ok: true });
    }

    // Support tool: change one person's saved location. Needs the x-cron-secret header.
    // Body: { name, from, to } updates every person with that name and current location.
    if (req.method === "POST" && url.pathname === "/api/admin/set-location") {
      const secret = Bun.env.CRON_SECRET;
      if (!secret || (req.headers.get("x-cron-secret") || "") !== secret) return json({ error: "forbidden" }, { status: 403 });
      const b = await readJson(req);
      const nm = String(b?.name || "").trim(), from = String(b?.from || "").trim().toLowerCase(), to = String(b?.to || "").trim().slice(0, 80);
      if (!nm || !from || !to) return json({ error: "invalid" }, { status: 400 });
      const tz = await resolveTimezoneFromLocation(to);
      let changed = 0;
      for (const id of await listRoomIds()) {
        const st = await loadState(id);
        for (const k of ["mark", "nikita"] as PersonKey[]) {
          const p: any = st.people?.[k];
          if (p && String(p.name || "").trim() === nm && String(p.location || "").trim().toLowerCase() === from) {
            await saveState(id, (s) => { const q: any = s.people?.[k]; if (q) { q.location = to; if (tz) q.tz = tz; } });
            changed++;
          }
        }
      }
      return json({ ok: true, changed, tz });
    }

    // Admin tool: skip a room's current Never Have I Ever prompt and start a
    // fresh round from the room's own set (friend matches get the next
    // getting-to-know-you prompt). Same secret as the reminder.
    if (req.method === "POST" && url.pathname === "/api/admin/nhie-refresh") {
      const secret = Bun.env.CRON_SECRET;
      if (!secret || (req.headers.get("x-cron-secret") || "") !== secret) return json({ error: "forbidden" }, { status: 403 });
      const nb = await readJson(req);
      const rid = typeof nb?.roomId === "string" ? nb.roomId : "";
      if (!rid || !(await roomExists(rid))) return json({ error: "invalid" }, { status: 400 });
      const st = await saveState(rid, (s) => { s.nhie = newRound(s.nhie, roomRelationship(s)); });
      console.log("[admin] nhie refreshed room=" + rid + " round=" + (st.nhie && st.nhie.round));
      return json({ ok: true, round: st.nhie && st.nhie.round, text: st.nhie && st.nhie.text });
    }

    // Admin tool: end a room (without erasing it). Same secret as the reminder.
    if (req.method === "POST" && url.pathname === "/api/admin/close") {
      const secret = Bun.env.CRON_SECRET;
      if (!secret || (req.headers.get("x-cron-secret") || "") !== secret) return json({ error: "forbidden" }, { status: 403 });
      const cb = await readJson(req);
      const rid = typeof cb?.roomId === "string" ? cb.roomId : "";
      if (!rid) return json({ error: "invalid" }, { status: 400 });
      await saveState(rid, (s) => { s.closed = true; s.closedBy = "admin"; });
      console.log("[admin] closed room " + rid);
      return json({ ok: true });
    }

    // Admin tool: change a room's display name (title only; the room code and
    // links stay the same). Blank removes the name.
    if (req.method === "POST" && url.pathname === "/api/admin/rename") {
      const secret = Bun.env.CRON_SECRET;
      if (!secret || (req.headers.get("x-cron-secret") || "") !== secret) return json({ error: "forbidden" }, { status: 403 });
      const rb = await readJson(req);
      const rid = typeof rb?.roomId === "string" ? rb.roomId : "";
      const nm = typeof rb?.name === "string" ? rb.name.trim().slice(0, 40) : "";
      const newCode = typeof rb?.code === "string" ? rb.code.trim().toLowerCase() : "";
      if (!rid || !(await roomExists(rid))) return json({ error: "invalid" }, { status: 400 });
      if (newCode) {
        // A friendlier room code. The old code keeps working as the stored id.
        if (!/^[a-z0-9]{4,40}$/.test(newCode)) return json({ error: "bad_code" }, { status: 400 });
        if (!(await addRoomAlias(newCode, rid))) return json({ error: "code_taken" }, { status: 409 });
      }
      await saveState(rid, (s) => { if (nm) s.roomName = nm; else delete s.roomName; if (newCode) s.roomCode = newCode; });
      console.log("[admin] renamed room " + rid + " -> " + (nm || "(no name)") + (newCode ? " code " + newCode : ""));
      return json({ ok: true });
    }

    // Admin tool: correct a person's registered city (and timezone). Body:
    // { roomId, who, location }.
    if (req.method === "POST" && url.pathname === "/api/admin/location") {
      const secret = Bun.env.CRON_SECRET;
      if (!secret || (req.headers.get("x-cron-secret") || "") !== secret) return json({ error: "forbidden" }, { status: 403 });
      const lb = await readJson(req);
      const rid = typeof lb?.roomId === "string" ? lb.roomId : "";
      const who = lb?.who;
      let loc = typeof lb?.location === "string" ? lb.location.trim().slice(0, 80) : "";
      if (!rid || !isPerson(who) || !loc || !(await roomExists(rid))) return json({ error: "invalid" }, { status: 400 });
      if (!(await isCityLevelLocation(loc))) return json({ error: "city_required" }, { status: 400 });
      loc = await canonicalPlaceLabel(loc);
      const tzNew = await resolveTimezoneFromLocation(loc);
      let found = false;
      await saveState(rid, (s) => {
        const p = s.people && s.people[who];
        if (!p) return;
        found = true;
        p.location = loc;
        if (tzNew) p.tz = tzNew;
      });
      if (!found) return json({ error: "no_person" }, { status: 404 });
      console.log("[admin] location room=" + rid + " who=" + who + " -> " + loc + (tzNew ? " (" + tzNew + ")" : ""));
      return json({ ok: true, location: loc });
    }

    // Admin tool: email a "finish registering" reminder to someone whose email
    // sign-up is still unconfirmed. Called by the nearune-admin service with
    // the x-cron-secret header. Body: { roomId, who }.
    // Admin Home "Refresh now": run the stats snapshot on demand.
    if (req.method === "POST" && url.pathname === "/api/admin/stats-refresh") {
      const secret = Bun.env.CRON_SECRET;
      if (!secret || (req.headers.get("x-cron-secret") || "") !== secret) return json({ error: "forbidden" }, { status: 403 });
      // Waits up to 45s (under the 60s idle limit); a slower run keeps going and saves when done.
      const run = refreshStats().then(() => "done", (e: any) => "error: " + String(e?.message || e).slice(0, 120));
      const res = await Promise.race([run, new Promise<string>((r) => setTimeout(() => r("pending"), 45_000))]);
      if (res === "done") return json({ ok: true });
      if (res === "pending") return json({ ok: true, pending: true });
      return json({ error: res }, { status: 500 });
    }

    // Admin Home "Remind" button: one notification to the person who set up
    // the room (the inviter), about sending or re-sending their invite. Same
    // wording as the automatic invite reminders. At most once every 20 hours.
    if (req.method === "POST" && url.pathname === "/api/admin/invite-remind") {
      const secret = Bun.env.CRON_SECRET;
      if (!secret || (req.headers.get("x-cron-secret") || "") !== secret) return json({ error: "forbidden" }, { status: 403 });
      const b = await readJson(req);
      const rid = typeof b?.roomId === "string" ? b.roomId : "";
      if (!rid) return json({ error: "invalid" }, { status: 400 });
      const st: any = await loadState(rid);
      const keys = (["mark", "nikita"] as PersonKey[]).filter((k) => st.people && st.people[k] && st.people[k].confirmed);
      if (st.closed || st.origin === "friend" || keys.length !== 1) return json({ error: "nothing_pending" }, { status: 409 });
      const inviterKey = keys[0];
      const sub = st.pushSubs && st.pushSubs[inviterKey];
      if (!sub) return json({ error: "no_push" }, { status: 409 });
      if (st.adminInviteRemindAt && Date.now() - Date.parse(st.adminInviteRemindAt) < 20 * 60 * 60 * 1000) return json({ error: "too_soon" }, { status: 429 });
      const f = st.funnel || {};
      const sent = !!(f.invite_shared || f.invite_emailed);
      const wA = invitedLabel(st.relationship);
      // Mark can send his own wording (Dec 4: an apology after the invite
      // screens were hard to read); otherwise the standard reminder.
      const cTitle = typeof b?.title === "string" ? b.title.trim().slice(0, 80) : "";
      const cBody = typeof b?.body === "string" ? b.body.trim().slice(0, 220) : "";
      const title = cTitle && cBody ? cTitle : sent ? cap(wA) + " hasn't seen today's question yet" : "Who do you wish you talked to more?";
      const body = cTitle && cBody ? cBody : sent
        ? "A quick note from you can help. Tap to send your link again, so you can start answering together."
        : "Your room is ready. Send it to them, and today's question opens for you both.";
      const res = await sendPush(sub, { title, body, tag: "invite-nudge", url: "/r/" + rid + "/?resend=1" } as any);
      console.log("[invite-remind] room=" + rid + " ok=" + res.ok + (cTitle && cBody ? " custom" : ""));
      if (res.gone) await saveState(rid, (s) => { if (s.pushSubs) delete s.pushSubs[inviterKey]; });
      if (!res.ok) return json({ error: res.gone ? "no_push" : "send_failed" }, { status: 502 });
      await saveState(rid, (s) => { s.adminInviteRemindAt = new Date().toISOString(); });
      return json({ ok: true });
    }

    if (req.method === "POST" && url.pathname === "/api/admin/remind") {
      const secret = Bun.env.CRON_SECRET;
      if (!secret || (req.headers.get("x-cron-secret") || "") !== secret) return json({ error: "forbidden" }, { status: 403 });
      const b = await readJson(req);
      const rid = typeof b?.roomId === "string" ? b.roomId : "";
      const w = b?.who;
      if (!rid || !isPerson(w)) return json({ error: "invalid" }, { status: 400 });
      const st = await loadState(rid);
      const pp = st.people && st.people[w];
      const pc = st.pendingConfirm && st.pendingConfirm[w];
      if (!pp || pp.emailVerified !== false || !pc) return json({ error: "nothing_pending" }, { status: 409 });
      if (!pc.email) return json({ error: "no_email_kept" }, { status: 409 });
      if ((pc.reminders || 0) >= 3) return json({ error: "max_reminders" }, { status: 429 });
      if (pc.remindedAt && Date.now() - new Date(pc.remindedAt).getTime() < 20 * 60 * 60 * 1000) return json({ error: "too_soon" }, { status: 429 });
      const fwd = req.headers.get("x-forwarded-proto");
      const origin = fwd ? fwd + "://" + url.host : url.origin;
      const rPrefix = rid ? "/r/" + rid : "";
      const link = origin + rPrefix + "/api/confirm?who=" + w + "&token=" + pc.token;
      const [subjR, hiR, bodyR, linkR, footR] = await translateEmailStrings(
        [
          "Finish setting up Nearune",
          "Hi",
          "You started setting up Nearune but haven't confirmed your email yet. It takes one tap:",
          "Confirm your email",
          "Not you, or already done? You can ignore this email.",
        ],
        pp.language
      );
      const rr = await sendEmail(
        pc.email,
        subjR,
        "<p>" + hiR + " " + pp.name + ",</p><p>" + bodyR + "</p>" +
          "<p><a href=\"" + link + "\">" + linkR + "</a></p>" +
          "<p style=\"color:#888;font-size:0.9em\">" + footR + "</p>"
      );
      console.log("[remind] room=" + (rid || "main") + " who=" + w + " ok=" + rr.ok + (rr.ok ? "" : " error=" + rr.error));
      if (rr.ok) {
        await saveState(rid, (s) => {
          const e = s.pendingConfirm && s.pendingConfirm[w];
          if (e) { e.reminders = (e.reminders || 0) + 1; e.remindedAt = new Date().toISOString(); }
        });
      }
      return json({ ok: rr.ok, error: rr.error });
    }

    if (req.method === "POST" && url.pathname === "/api/cron/daily-push") {
      const secret = Bun.env.CRON_SECRET;
      const given = req.headers.get("x-cron-secret") || "";
      if (!secret || given !== secret) return json({ error: "forbidden" }, { status: 403 });
      if (!anyPushConfigured) return json({ ok: true, sent: 0, note: "push not configured" });
      // The morning reminder now goes out from morningReminderSweep() at 9 AM
      // each person's own time. This once-a-day call (5 PM Pacific for
      // everyone) is kept answering so the outside scheduler doesn't fail.
      if (MORNING_IN_SERVER) return json({ ok: true, sent: 0, note: "morning reminder runs in the server at 9 AM each person's time" });
      const ids = await listRoomIds();
      let sent = 0;
      for (const id of ids) {
        try {
          const state = await loadState(id);
          if (!state.pushSubs) continue;
          const today = todayKeyFor(state);
          if (state.pushLastMorningKey === today) continue;
          const count = unansweredCount(state, today);
          if (count > 0) {
            for (const who of ["mark", "nikita"] as PersonKey[]) {
              const a = state.answers[today];
              const answered = !!(a && a[who] && a[who]!.text);
              const sub = state.pushSubs[who];
              if (answered || !sub) continue;
              const res = await sendPush(sub, {
                title: "Today's question is up",
                body: "Your Nearune question for today is ready.",
                badge: count,
                tag: "morning",
              });
              if (res.ok) sent++;
              if (res.gone) {
                await saveState(id, (s) => {
                  if (s.pushSubs) delete s.pushSubs[who];
                });
              }
            }
          }
          await saveState(id, (s) => {
            s.pushLastMorningKey = today;
          });
        } catch (err) {
          console.error("[cron-push] room " + id + " failed", err);
        }
      }
      return json({ ok: true, sent });
    }

    // Room visibility and the delete-room action now live in the separate
    // nearune-admin service (admin-app/), which reads this same storage —
    // see that service for the /admin equivalent.

    if (req.method === "GET" && restPath === "/") {
      // A made-up or mistyped room code must not open a blank sign-up screen
      // (registering there would quietly create a stray room).
      if (roomId && !(await roomExists(roomId))) return new Response(null, { status: 302, headers: { location: "/new?notfound=1" } });
      // Date-tag icon URLs so iOS treats each day's icon as a fresh resource.
      const html = buildPageHtml(roomId, todayKeyPT());
      return new Response(html, {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store, must-revalidate" },
      });
    }

    if (req.method === "GET" && url.pathname === "/api/qa") {
      // Summary only (counts and check names, no room data).
      return json(lastQaReport() || (await runQa()));
    }

    if (req.method === "GET" && restPath === "/api/state") {
      let state = await loadState(roomId);
      // A Make a friend room still waiting for its match is open on someone's
      // phone: they're around, so check them in (and pair them if someone
      // asked meanwhile). At most every 10 minutes per room.
      if (state.friendWaiting && !state.closed && Date.now() - (friendSeenAt.get(roomId) || 0) > 10 * 60 * 1000) {
        friendSeenAt.set(roomId, Date.now());
        await friendSeenRoom(roomId).catch(() => {});
        state = await loadState(roomId);
      }
      { const sw = url.searchParams.get("who"); if (isPerson(sw)) checkTraveling(clientIp(req, server), roomId, sw, state.people && state.people[sw as PersonKey]); }
      // Existing users: a room with anyone located in (or traveling to) a blocked country is closed.
      try {
        for (const k of ["mark", "nikita"] as PersonKey[]) {
          const p: any = state.people?.[k];
          if (!p) continue;
          if (await isBlockedLocation(String(p.location || "")) || (p.travelLocation && await isBlockedLocation(String(p.travelLocation)))) {
            return json({ error: "region_unavailable" }, { status: 403 });
          }
        }
      } catch {}
      // Self-heal: a person with a saved location but no timezone (the
      // lookup failed at registration) would otherwise show UTC clocks.
      // Resolve it now, at most once every 10 minutes per room.
      try {
        const missing = (["mark", "nikita"] as PersonKey[]).filter((k) => state.people?.[k]?.location && !state.people?.[k]?.tz);
        const last = tzBackfillAt.get(roomId) || 0;
        if (missing.length && Date.now() - last > 10 * 60 * 1000) {
          tzBackfillAt.set(roomId, Date.now());
          const found: Partial<Record<PersonKey, string>> = {};
          for (const k of missing) {
            const tz = await resolveTimezoneFromLocation(state.people![k]!.location!);
            if (tz) found[k] = tz;
          }
          if (Object.keys(found).length) {
            state = await saveState(roomId, (s) => {
              for (const k of Object.keys(found) as PersonKey[]) {
                if (s.people?.[k] && !s.people[k]!.tz) s.people[k]!.tz = found[k];
              }
            });
          }
        }
      } catch (e) { /* never block state on a timezone lookup */ }
      try { roomQaOnce(roomId, state); } catch (e) {}
      const out: any = forClient(state);
      // Never Have I Ever: a viewer may always see their OWN answer (never the partner's).
      try {
        const who = url.searchParams.get("who");
        const mine = (who === "mark" || who === "nikita") ? (state as any).nhie?.votes?.[who] : undefined;
        if (mine && out.nhie) out.nhie.mine = mine;
      } catch {}
      return json(out);
    }

    if (req.method === "POST" && restPath === "/api/delete-room") {
      // No password auth exists in this app — possessing the room link is
      // already the same trust level everything else here relies on, so
      // that's the bar for this too. Removes both people from the recovery
      // index (if they registered one), then wipes the room's data entirely.
      const cur = await loadState(roomId);
      if (cur.people) {
        for (const key of Object.keys(cur.people) as PersonKey[]) {
          const hash = cur.people[key]?.emailHash;
          if (hash) removeFromEmailIndex(hash, roomId, key).catch(() => {});
        }
      }
      await deleteRoom(roomId);
      return json({ ok: true });
    }

    if (req.method === "POST" && restPath === "/api/answer") {
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const { date, who, text } = body || {};
      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !isPerson(who) || typeof text !== "string" || !text.trim()) {
        return json({ error: "invalid" }, { status: 400 });
      }
      const trimmed = text.trim().slice(0, 4000);
      const blockedA = await moderate(roomId, who, "answer", trimmed, body.confirmFlagged === true);
      if (blockedA) return blockedA;
      let wasNewAnswer = false;
      const state = await saveState(roomId, (s) => {
        if (!s.answers[date]) s.answers[date] = {};
        const prev = s.answers[date][who];
        wasNewAnswer = !prev;
        s.answers[date][who] = {
          text: trimmed,
          at: prev?.at || new Date().toISOString(),
          ...(prev ? { editedAt: new Date().toISOString() } : {}),
        };
      });
      // First time both people have answered the same day: the room is real.
      if (wasNewAnswer) {
        try {
          const bothDays = Object.keys(state.answers || {}).filter((d) => { const a: any = state.answers[d]; return a && a.mark && a.mark.text && a.nikita && a.nikita.text; });
          if (bothDays.length === 1 && bothDays[0] === date) {
            const pp: any = state.people || {};
            slackFunnel("BOTH", ":sparkles: First answers from both: " + String((pp.mark && pp.mark.name) || "?") + " and " + String((pp.nikita && pp.nikita.name) || "?") + (state.origin === "friend" ? " (Make a friend match)" : "") + " · room " + roomId + " · " + nowPT());
          }
        } catch {}
      }
      // Nudge whoever hasn't answered yet, and sync badges to the shared
      // "how many of you two still need to answer today" count (0/1/2) —
      // both people's badges always show the same number. Fire-and-forget —
      // a slow or failed push shouldn't delay the answer response, and a
      // dead subscription is cleaned up in the background rather than
      // blocking this request.
      if (anyPushConfigured && state.pushSubs) {
        const count = unansweredCount(state, date);
        if (count > 0) {
          const answererName = state.people?.[who]?.name || "Your partner";
          for (const other of (["mark", "nikita"] as PersonKey[]).filter((k) => k !== who)) {
            const a = state.answers[date];
            const answered = !!(a && a[other] && a[other]!.text);
            const sub = state.pushSubs[other];
            if (answered || !sub) continue;
            // Opens this room (not whichever room the app was last on), and
            // the tag is per room so two rooms' alerts don't replace each other.
            sendPush(sub, {
              title: answererName + " answered today's question",
              body: "Your turn on Nearune.",
              badge: count,
              tag: "partner-answered-" + roomId,
              url: "/r/" + roomId + "/",
            } as any)
              .then((res) => {
                if (res.gone) {
                  saveState(roomId, (s) => {
                    if (s.pushSubs) delete s.pushSubs[other];
                  }).catch(() => {});
                }
              })
              .catch(() => {});
          }
          // The answerer's own native badge still shows the pre-answer
          // count — a real alert push only went to whoever hasn't answered
          // yet, and native has no client-side badge API to update it
          // locally otherwise. Won't show as a visible banner in practice:
          // this fires immediately after the person's own answer request
          // completes, so their app is in the foreground, and the app has
          // no `presentationOptions` configured, which means iOS presents
          // nothing for a foregrounded notification — only the badge
          // updates. Only needed for APNs; web subs sync locally via the
          // poll loop.
          const ownSub = state.pushSubs[who];
          if (ownSub && ownSub.kind === "apns") {
            // Same words as the line under their answer in the room.
            const otherKey = (["mark", "nikita"] as PersonKey[]).find((k) => k !== who)!;
            const otherName = state.people?.[otherKey]?.name;
            sendPush(ownSub, {
              title: "Answer saved",
              body: otherName ? "Sent — waiting for " + otherName + " to answer too." : "Sent — they'll see it when they join.",
              badge: count,
              tag: "own-answered",
            })
              .then((res) => {
                if (res.gone) {
                  saveState(roomId, (s) => {
                    if (s.pushSubs) delete s.pushSubs[who];
                  }).catch(() => {});
                }
              })
              .catch(() => {});
          }
        } else {
          // Both answers are in — clear both native badges to 0. Native has
          // no client-side badge API (no navigator.setAppBadge in
          // Capacitor's WebView), so a push is the only way to update it —
          // but a silent (content-available) push is low-priority and iOS
          // can throttle its delivery for an unpredictable amount of time,
          // which isn't good enough for "the badge should clear now". A
          // real alert push is delivered immediately, so this sends one to
          // both people, collapsed under one tag so re-editing an answer
          // afterward doesn't pile up repeat notifications. Web
          // subscriptions already sync their own badge client-side, so this
          // only targets APNs.
          for (const person of ["mark", "nikita"] as PersonKey[]) {
            const sub = state.pushSubs[person];
            if (!sub || (sub.kind !== "apns" && sub.kind !== "fcm")) continue;
            const solo = isSoloRoom(state);
            sendPush(sub, {
              title: solo ? "Answer saved" : "You're all caught up",
              body: solo ? "Invite someone on Nearune to see their answer too." : "Both answers are in for today on Nearune.",
              badge: 0,
              tag: "day-complete",
            })
              .then((res) => {
                if (res.gone) {
                  saveState(roomId, (s) => {
                    if (s.pushSubs) delete s.pushSubs[person];
                  }).catch(() => {});
                }
              })
              .catch(() => {});
          }
        }
      }
      recordRoomUse(roomId, "answer");
      return json(forClient(state));
    }

    // "Make a friend" rooms are joined only through the invite token the
    // matcher issued: no open registration, and no inviting third parties.
    if (req.method === "POST" && (restPath === "/api/register" || restPath === "/api/invite")) {
      if ((await loadState(roomId)).origin === "friend") return json({ error: "not_allowed" }, { status: 403 });
    }

    // Leave a "Make a friend" room, optionally reporting the other person.
    // Ends the room for both, and those two devices are never paired again.
    // Make a friend -> Become friends. {who, yes}: yes asks (or accepts when
    // the other person already asked); no cancels or declines.
    if (req.method === "POST" && restPath === "/api/become-friends") {
      const body = await readJson(req);
      const who = body && body.who;
      if (!isPerson(who)) return json({ error: "invalid" }, { status: 400 });
      const cur = await loadState(roomId);
      if (cur.origin !== "friend" || cur.closed || cur.friendWaiting) return json({ error: "not_allowed" }, { status: 400 });
      if (cur.friendsAt) return json(forClient(cur));
      const other: PersonKey = who === "mark" ? "nikita" : "mark";
      if (body.yes !== true) {
        const st0 = await saveState(roomId, (s) => { delete s.friendRequest; });
        console.log("[become-friends] room=" + roomId + " " + who + " said not now / cancelled");
        return json(forClient(st0));
      }
      if (daysBothAnswered(cur) < FRIENDS_AFTER_DAYS) return json({ error: "too_soon" }, { status: 409 });
      const accepting = !!(cur.friendRequest && cur.friendRequest.by === other);
      const st = await saveState(roomId, (s) => {
        if (accepting) { s.friendsAt = new Date().toISOString(); delete s.friendRequest; }
        else s.friendRequest = { by: who, at: new Date().toISOString() };
      });
      const me = String((st.people && st.people[who] && st.people[who]!.name) || "Your match");
      const them = String((st.people && st.people[other] && st.people[other]!.name) || "your match");
      console.log("[become-friends] room=" + roomId + " " + who + (accepting ? " accepted, now friends" : " asked"));
      if (accepting) slackFunnel("MATCHED", ":handshake: *Became friends:* " + me + " and " + them + " · room " + roomId + " · " + nowPT());
      const sub = st.pushSubs && st.pushSubs[other];
      if (anyPushConfigured && sub) {
        sendPush(sub, accepting
          ? { title: "You and " + me + " are friends on Nearune \uD83E\uDD1D", body: "Photos, the photo puzzle and links are on now.", tag: "became-friends", url: "/r/" + roomId + "/" }
          : { title: me + " wants to become friends \uD83E\uDD1D", body: "Say yes to share photos, the photo puzzle and links.", tag: "friend-request", url: "/r/" + roomId + "/" } as any).then((r) => { if (r.gone) dropDeadPush(roomId, other, sub, "friends alert"); }).catch(() => {});
      }
      return json(forClient(st));
    }

    if (req.method === "POST" && restPath === "/api/leave-friend") {
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const who = body.who;
      if (!isPerson(who)) return json({ error: "invalid" }, { status: 400 });
      const cur = await loadState(roomId);
      if (cur.origin !== "friend") return json({ error: "not_friend_room" }, { status: 400 });
      // Still waiting for a match: "Stop looking". Out of the line, room closes.
      if (cur.friendWaiting) {
        await friendCancelRoom(roomId);
        const closedSt = await saveState(roomId, (s) => { delete s.friendWaiting; s.closed = true; if (!s.closedBy) s.closedBy = who; });
        console.log("[friend-leave] room=" + roomId + " stopped looking (no match yet)");
        return json(forClient(closedSt));
      }
      const wasClosed = !!cur.closed;
      const report = body.report === true;
      const about: PersonKey = who === "mark" ? "nikita" : "mark";
      const note = typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 300) : undefined;
      // Why they reported (Mark, Nov 30): one of a few reasons, picked on the
      // Report sheet.
      const REPORT_REASONS: Record<string, string> = { spam: "Spam or scam", abuse: "Rude, hateful or sexual", fake: "Fake profile or lying about who they are", minor: "Seems to be under 18", other: "Something else" };
      const reason = report && typeof body.reason === "string" && REPORT_REASONS[body.reason] ? body.reason : undefined;
      const state = await saveState(roomId, (s) => {
        s.closed = true;
        if (!s.closedBy) s.closedBy = who;
        if (report) s.reported = true;
        if (!s.reports) s.reports = [];
        s.reports.push({ by: who, about, kind: report ? "friend-report" : "friend-leave", ...(reason ? { reason } : {}), note, at: new Date().toISOString() });
        if (s.reports.length > 50) s.reports = s.reports.slice(-50);
      });
      await friendBlock(cur.friendDevices && cur.friendDevices.mark, cur.friendDevices && cur.friendDevices.nikita);
      // A plain leave (not a report) before the other person answered anything:
      // they did nothing wrong, so they go back to the front of the line.
      if (!report && !wasClosed) {
        const stayerAnswered = Object.values((cur as any).answers || {}).some((day: any) => day && day[about]);
        const sp: any = cur.people && (cur.people as any)[about];
        if (!stayerAnswered) {
          await friendRequeue(cur.friendDevices && (cur.friendDevices as any)[about],
            sp && sp.name && sp.location ? { name: sp.name, location: sp.location, language: sp.language || "English", ...(sp.tz ? { tz: sp.tz } : {}) } : undefined);
          console.log("[friend-leave] room=" + roomId + " other person requeued at front");
        }
      }
      console.log("[friend-leave] room=" + roomId + " by=" + who + " report=" + report + (reason ? " reason=" + reason : "") + (note ? " note=" + JSON.stringify(note) : ""));
      if (report) {
        const pp: any = cur.people || {};
        const byName = String((pp[who] && pp[who].name) || "Someone"), aboutName = String((pp[about] && pp[about].name) || "their match");
        const mins = cur.createdAt ? Math.max(0, Math.round((Date.now() - Date.parse(cur.createdAt)) / 60000)) : -1;
        slackPost(":triangular_flag_on_post: " + byName + " reported " + aboutName + (pp[about] && pp[about].location ? " (" + pp[about].location + ")" : "") + " in room " + roomId + ": *" + (reason ? REPORT_REASONS[reason] : "no reason given") + "*" + (note ? " \u2014 \"" + note + "\"" : "") + (mins >= 0 ? " \u00b7 " + (mins < 120 ? mins + " min" : Math.round(mins / 60) + " h") + " after the match" : "") + ".", "report");
      }
      return json(forClient(state));
    }

    // Report objectionable content from your partner (photo, answer,
    // comment, puzzle, …). Logged for the app owner — visible in the server
    // logs and stored (not sent to browsers) on the room.
    // In-app feedback (Mark, Dec 2; Google Play Child Safety Standards): send
    // feedback, a problem or a safety concern without leaving the app. Kept in
    // a side file for the Nearune team and posted to #nearune-alert.
    if (req.method === "POST" && restPath === "/api/feedback") {
      const body = await readJson(req);
      const KINDS: Record<string, string> = { idea: "Idea or feedback", problem: "Something isn't working", safety: "Safety concern", child: "Child safety concern" };
      const kind = body && typeof body.kind === "string" && KINDS[body.kind] ? body.kind : "";
      const message = body && typeof body.message === "string" ? body.message.trim().slice(0, 2000) : "";
      const replyTo = body && typeof body.replyTo === "string" ? body.replyTo.trim().slice(0, 200) : "";
      if (!isPerson(body?.who) || !kind || message.length < 3) return json({ error: "invalid" }, { status: 400 });
      if (!rateLimit("feedback:" + roomId + ":" + body.who, 5, 60 * 60 * 1000)) return json({ error: "rate_limited" }, { status: 429 });
      const entry = { at: new Date().toISOString(), room: roomId, who: body.who, kind, message, replyTo: replyTo || undefined };
      try {
        let list: any[] = [];
        try { list = JSON.parse((await readSideFile("feedback.json")) || "[]"); } catch { list = []; }
        list.push(entry);
        if (list.length > 2000) list = list.slice(-2000);
        await writeSideFile("feedback.json", JSON.stringify(list));
      } catch (e) { console.error("[feedback] save failed", e); }
      console.log("[feedback] room=" + roomId + " kind=" + kind + " len=" + message.length);
      const icon = kind === "child" || kind === "safety" ? ":rotating_light:" : kind === "problem" ? ":wrench:" : ":speech_balloon:";
      slackPost(icon + " *" + KINDS[kind] + "* from room " + roomId + (replyTo ? " (reply to: " + replyTo + ")" : "") + ":\n>" + message.replace(/\n/g, "\n>"), "feedback");
      return json({ ok: true });
    }

    if (req.method === "POST" && restPath === "/api/report") {
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const { who, kind, note } = body || {};
      if (!isPerson(who) || typeof kind !== "string") return json({ error: "invalid" }, { status: 400 });
      const about: PersonKey = who === "mark" ? "nikita" : "mark";
      const cleanKind = kind.slice(0, 30);
      const cleanNote = typeof note === "string" ? note.slice(0, 300) : undefined;
      const state = await saveState(roomId, (s) => {
        if (!s.reports) s.reports = [];
        s.reports.push({ by: who, about, kind: cleanKind, note: cleanNote, at: new Date().toISOString() });
        if (s.reports.length > 50) s.reports = s.reports.slice(-50);
      });
      console.log("[report] room=" + (roomId || "legacy") + " by=" + who + " about=" + about + " kind=" + cleanKind + (cleanNote ? " note=" + JSON.stringify(cleanNote) : ""));
      return json(forClient(state));
    }

    // Block / unblock your partner: hides their photo, answers, comments and
    // puzzle from YOUR screen only.
    if (req.method === "POST" && restPath === "/api/block") {
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const { who, blocked } = body || {};
      if (!isPerson(who) || typeof blocked !== "boolean") return json({ error: "invalid" }, { status: 400 });
      const state = await saveState(roomId, (s) => {
        if (!s.blocked) s.blocked = {};
        if (blocked) s.blocked[who] = true; else delete s.blocked[who];
      });
      return json(forClient(state));
    }

    if (req.method === "POST" && restPath === "/api/comment") {
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const { date, who, text } = body || {};
      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !isPerson(who) || typeof text !== "string" || !text.trim()) {
        return json({ error: "invalid" }, { status: 400 });
      }
      const trimmed = text.trim().slice(0, 300);
      const blockedC = await moderate(roomId, who, "comment", trimmed, body.confirmFlagged === true);
      if (blockedC) return blockedC;
      const state = await saveState(roomId, (s) => {
        if (!s.comments[date]) s.comments[date] = [];
        s.comments[date].push({ who, text: trimmed, at: new Date().toISOString() });
      });
      return json(forClient(state));
    }

    if (req.method === "GET" && restPath === "/api/geo") {
      const location = url.searchParams.get("location") || "";
      const info = await resolveLocationInfo(location);
      const city = await isCityLevelLocation(location);
      let places = await searchPlaces(location);
      let suggested = false;
      // Nothing matches as typed (a misspelling): offer the places for the corrected spelling.
      if (!places.length && info.corrected) { places = await searchPlaces(info.corrected); suggested = places.length > 0; }
      return json({ ...info, city, places, suggested });
    }

    // "Use my current location": turns browser coordinates into a "City, Region, Country" label.
    // Coordinates are rounded to about a kilometre and not stored.
    if (req.method === "GET" && restPath === "/api/reverse-geo") {
      if (!rateLimit("reverse-geo:" + clientIp(req, server), 20, 60 * 60 * 1000)) return json({ error: "rate_limited" }, { status: 429 });
      const lat = Number(url.searchParams.get("lat")), lon = Number(url.searchParams.get("lon"));
      if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return json({ error: "invalid" }, { status: 400 });
      try {
        const r = await fetch("https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=en&lat=" + lat.toFixed(2) + "&lon=" + lon.toFixed(2), { headers: { "user-agent": "Nearune/1.0 (https://nearune.ai)" } });
        if (!r.ok) return json({ label: null });
        const d: any = await r.json();
        const a = d?.address || {};
        const city = a.city || a.town || a.village || a.municipality || a.hamlet || a.suburb || "";
        if (!city) return json({ label: null });
        {
          const cc3 = String(a.country_code || "").toUpperCase();
          const st = a.state || a.region || "";
          return json({ label: [city, regionAbbr(cc3, st), cc3 || a.country || ""].filter(Boolean).join(", ") });
        }
      } catch { return json({ label: null }); }
    }

    // SANDBOX EXPERIMENT: current weather at the OTHER person's registered
    // location — used to tint the app's background. `who` is the person
    // asking, so this looks up their partner.
    // Both people's weather in one call — the client picks which one to
    // display (its own partner's, by default, or the previewed person's
    // partner's, in the click-to-preview experiment), which needs no extra
    // round trip this way since currentWeather() is cached per location
    // server-side regardless.
    if (req.method === "GET" && restPath === "/api/weather") {
      const state = await loadState(roomId);
      const today = todayKeyFor(state);
      const [markWeather, nikitaWeather] = await Promise.all([
        currentWeather(effectiveLocation(state.people?.mark, today)),
        currentWeather(effectiveLocation(state.people?.nikita, today)),
      ]);
      return json({ weather: { mark: markWeather, nikita: nikitaWeather } });
    }

    // SANDBOX EXPERIMENT: top local news story (biased toward genuinely
    // odd/funny real stories — see localnews.ts) at each person's
    // effective location (their travel city if they've set one and it
    // hasn't expired, their registered home city otherwise — see
    // util.ts's effectiveLocation) — same shape and caching approach as
    // /api/weather above, no API key required.
    if (req.method === "GET" && restPath === "/api/news") {
      const state = await loadState(roomId);
      const today = todayKeyFor(state);
      const [markNews, nikitaNews] = await Promise.all([
        topLocalStory(effectiveLocation(state.people?.mark, today)),
        topLocalStory(effectiveLocation(state.people?.nikita, today)),
      ]);
      return json({ news: { mark: markNews, nikita: nikitaNews } });
    }

    // Today's public holiday where each person is, by their own local date
    // (see holidays.ts). Shown above today's question.
    if (req.method === "GET" && restPath === "/api/holidays") {
      const state = await loadState(roomId);
      const today = todayKeyFor(state);
      const out: any[] = [];
      for (const k of ["mark", "nikita"] as PersonKey[]) {
        const p = state.people?.[k];
        if (!p || !p.confirmed) continue;
        const loc = effectiveLocation(p, today);
        const cc = loc ? await resolveCountryCode(loc) : null;
        if (!cc) continue;
        const tz = effectiveTz(p, today) || p.tz || "UTC";
        let day = today;
        try { day = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); } catch {}
        let countryName = cc.toUpperCase();
        try { countryName = new Intl.DisplayNames(["en"], { type: "region" }).of(cc.toUpperCase()) || countryName; } catch {}
        const list = await holidaysOn(cc, day, countryName);
        for (const hd of list) out.push({ who: k, country: cc.toUpperCase(), name: hd.name, about: hd.about });
      }
      return json({ holidays: out });
    }

    // Top songs chart (see music.ts) at each person's effective location —
    // same shape/caching approach as /api/weather and /api/news above, no
    // API key required. Country-level, not city-level (see music.ts for
    // why) — `limit` lets the client ask for the full top-5 at once rather
    // than needing a second round trip when someone expands the list.
    // Each person's "song for today" from Alba (see themesong.ts). Off unless
    // the room is listed in ALBA_SONG_ROOMS; then { songs: null }.
    if (req.method === "GET" && restPath === "/api/theme-song") {
      if (!rateLimit("theme-song:" + clientIp(req, server), 240, HOUR)) return json({ error: "rate_limited" }, { status: 429 });
      // ALBA_LINK=on shows "Already have Alba? Connect it" (turn on once Alba 1.3.0 is in the stores).
      // ALBA_IOS_LIVE=on shows Get Alba on iPhone (turn on once Alba is approved in the App Store).
      return json({ songs: await themeSongsForRoom(roomId), albaLink: Bun.env.ALBA_LINK === "on", albaIos: Bun.env.ALBA_IOS_LIVE === "on" });
    }

    // The person's code to connect their Alba app, and disconnecting from the room side.
    // "Bring in more people", Powered by Vicini (src/vicini-link.ts).
    if (req.method === "POST" && restPath === "/api/vicini") {
      const body = await readJson(req);
      if ((body?.action === "start" || body?.action === "join") && !rateLimit("vicini:" + clientIp(req, server), 20, HOUR)) return json({ error: "rate_limited" }, { status: 429 });
      try {
        const out = await handleViciniRoom(roomId, body, publicOrigin);
        return json(out.body, { status: out.status });
      } catch (e: any) {
        console.log("[vicini-link] failed room=" + (roomId || "main") + " " + (e && e.message));
        return json({ error: "try_again" }, { status: 503 });
      }
    }

    if (req.method === "POST" && (restPath === "/api/alba-code" || restPath === "/api/alba-unlink")) {
      const body = await readJson(req);
      if (!isPerson(body?.who)) return json({ error: "invalid" }, { status: 400 });
      const cur = await loadState(roomId);
      if (!cur.people?.[body.who as PersonKey]) return json({ error: "invalid" }, { status: 400 });
      if (restPath === "/api/alba-unlink") {
        await unlinkPerson(roomId, body.who);
        return json({ ok: true });
      }
      if (!rateLimit("alba-code:" + clientIp(req, server), 30, HOUR)) return json({ error: "rate_limited" }, { status: 429 });
      return json({ code: await linkCodeFor(roomId, body.who) });
    }

    if (req.method === "GET" && restPath === "/api/music") {
      const state = await loadState(roomId);
      const today = todayKeyFor(state);
      const [markMusic, nikitaMusic] = await Promise.all([
        topSongs(effectiveLocation(state.people?.mark, today), 5),
        topSongs(effectiveLocation(state.people?.nikita, today), 5),
      ]);
      return json({ music: { mark: markMusic, nikita: nikitaMusic } });
    }

    // Top movies chart (see movies.ts) — same shape as /api/music above.
    if (req.method === "GET" && restPath === "/api/movies") {
      const state = await loadState(roomId);
      const today = todayKeyFor(state);
      const [markMovies, nikitaMovies] = await Promise.all([
        topMovies(effectiveLocation(state.people?.mark, today), 5),
        topMovies(effectiveLocation(state.people?.nikita, today), 5),
      ]);
      return json({ movies: { mark: markMovies, nikita: nikitaMovies } });
    }

    // Sets or clears a traveling override of where THIS person is shown as
    // being, for their partner's weather/local-lore widgets AND clock (see
    // types.ts's travel* fields and util.ts's effectiveLocation/
    // effectiveTz/isTraveling) — their real registered location/timezone,
    // the daily question rollover, and everything else are untouched. An
    // empty location clears it outright, back to home. `from`/`until` are
    // optional date keys (YYYY-MM-DD): `from` schedules travel ahead of
    // time instead of starting it immediately, and `showEarly` (only
    // meaningful with a future `from`) opts into the override appearing
    // TRAVEL_EARLY_DAYS days before `from` rather than exactly on it, so
    // the partner gets a few days' heads-up. Leaving out `until` means it
    // stays set until explicitly cleared.
    if (req.method === "POST" && restPath === "/api/travel") {
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const { who } = body || {};
      if (!isPerson(who)) return json({ error: "invalid" }, { status: 400 });
      let location = typeof body?.location === "string" ? body.location.trim().slice(0, 80) : "";
      const locBlocked = location ? await isBlockedLocation(location) : "";
      if (locBlocked) return json({ error: "region_unavailable", country: locBlocked }, { status: 403 });
      if (location && !(await isCityLevelLocation(location))) return json({ error: "city_required" }, { status: 400 });
      if (location) location = await canonicalPlaceLabel(location);
      const asDateKey = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) ? v.trim() : "");
      const from = asDateKey(body?.from);
      const until = asDateKey(body?.until);
      const showEarly = !!body?.showEarly;
      const travelLanguage = typeof body?.language === "string" ? body.language.trim().slice(0, 40) : "";
      // Resolved up front (needs a network call) rather than inside
      // saveState's mutator, which must stay synchronous — same geocoding
      // lookup registration uses (see geo.ts), so a travel city gets a
      // real timezone for the clock without anyone typing one by hand.
      const travelTz = location ? await resolveTimezoneFromLocation(location) : null;
      const state = await saveState(roomId, (s) => {
        if (!s.people || !s.people[who]) return;
        if (!location) {
          delete s.people[who]!.travelLocation;
          delete s.people[who]!.travelTz;
          delete s.people[who]!.travelFrom;
          delete s.people[who]!.travelUntil;
          delete s.people[who]!.travelShowEarly;
          delete s.people[who]!.travelLanguage;
          return;
        }
        s.people[who]!.travelLocation = location;
        if (travelTz) s.people[who]!.travelTz = travelTz;
        else delete s.people[who]!.travelTz;
        if (from) s.people[who]!.travelFrom = from;
        else delete s.people[who]!.travelFrom;
        if (until) s.people[who]!.travelUntil = until;
        else delete s.people[who]!.travelUntil;
        if (from && showEarly) s.people[who]!.travelShowEarly = true;
        else delete s.people[who]!.travelShowEarly;
        if (travelLanguage && travelLanguage !== s.people[who]!.language) s.people[who]!.travelLanguage = travelLanguage;
        else delete s.people[who]!.travelLanguage;
      });
      return json(forClient(state));
    }

    // Turn military (24-hour) time on or off for this person's clock.
    if (req.method === "POST" && restPath === "/api/military") {
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const who = body.who;
      if (!isPerson(who)) return json({ error: "invalid" }, { status: 400 });
      const on = body.on === true;
      const state = await saveState(roomId, (s) => {
        if (!s.people || !s.people[who]) return;
        if (on) s.people[who]!.military = true;
        else delete s.people[who]!.military;
      });
      return json(forClient(state));
    }

    // A section of the room page failed to draw on someone's device. The page
    // skips that section and keeps going; this just writes the error to the
    // log so it can be fixed. No personal data, capped length.
    if (req.method === "POST" && restPath === "/api/client-error") {
      if (!rateLimit("clienterr:" + clientIp(req, server), 30, HOUR)) return json({ ok: false }, { status: 429 });
      const ce = await readJson(req);
      const clip = (v: any, n: number) => String(v == null ? "" : v).replace(/[\r\n]+/g, " | ").slice(0, n);
      console.log("[client-error] room=" + (roomId || "main") + " who=" + clip(ce?.who, 10) + " part=" + clip(ce?.part, 30) + " msg=" + clip(ce?.msg, 200) + " at=" + clip(ce?.stack, 400) + " ua=" + clip(req.headers.get("user-agent"), 120));
      return json({ ok: true });
    }

    // What happened after each Send tap (the funnel below only keeps the first
    // time). "completed"/"cancelled" come from the share screen; "opened" means
    // WhatsApp or Messages opened, which can't tell us whether anything was
    // sent. Log only.
    if (req.method === "POST" && restPath === "/api/invite-share") {
      if (!rateLimit("invite-share:" + clientIp(req, server), 60, HOUR)) return json({ ok: false }, { status: 429 });
      const body = await readJson(req);
      const result = typeof body?.result === "string" && /^(tapped|completed|cancelled|opened|copied|failed)$/.test(body.result) ? body.result : "";
      const via = typeof body?.via === "string" && /^[a-z]{1,20}$/.test(body.via) ? body.via : "other";
      if (!result) return json({ ok: false }, { status: 400 });
      const cur = await loadState(roomId);
      if (roomId && !cur.createdAt) return json({ ok: false }, { status: 404 });
      console.log("[invite-share] room=" + (roomId || "main") + " result=" + result + " via=" + via + " \"" + inviteDevice(req.headers.get("user-agent") || "") + "\"");
      return json({ ok: true });
    }

    // Anonymous sign-up funnel: records the first time a room reaches each
    // step of the registration screens, so the admin view can show where
    // people give up. Whitelisted step names only; no personal data.
    if (req.method === "POST" && restPath === "/api/funnel") {
      if (!rateLimit("funnel:" + clientIp(req, server), 60, HOUR)) return json({ ok: false }, { status: 429 });
      const body = await readJson(req);
      const step = typeof body?.step === "string" ? body.step : "";
      if (!FUNNEL_STEPS.has(step)) return json({ ok: false }, { status: 400 });
      const cur = await loadState(roomId);
      if ((step === "invite_shared" || step === "invite_emailed") && roomId && !resendSlackSent.has(roomId) && cur.funnel && cur.funnel[step]) {
        const ar = await alertedRooms();
        if (ar.has(roomId)) {
          resendSlackSent.add(roomId);
          const ppl: any = cur.people || {};
          const ik = (["mark", "nikita"] as const).find((p) => ppl[p] && ppl[p].confirmed && !(cur.pendingInvite && cur.pendingInvite[p]));
          slackPost(":repeat: " + (ik ? String(ppl[ik].name || "Someone") : "Someone") + " sent their invite again after today's alert (room " + roomId + ").", "alert-resend");
        }
      }
      // Only rooms that were really created (never conjure a room from a made-up id).
      if (roomId && !cur.createdAt) return json({ ok: false }, { status: 404 });
      // Shout-outs (Mark, Nov 28): every share goes to #nearune-shout-outs so
      // he can find the post and thank them (Instagram posts carry @getnearune).
      if (step === "shout_fb" || step === "shout_ig" || step === "shout_more") {
        const card = typeof body?.card === "string" && /^(first|d3|d7|d30|d100|streak|matched|generic)$/.test(body.card) ? body.card : "";
        const who = body?.who === "mark" || body?.who === "nikita" ? body.who : "";
        const sk = roomId + ":" + step + ":" + card;
        if (!shoutSlackSent.has(sk) && rateLimit("shout-slack:" + roomId, 6, HOUR)) {
          shoutSlackSent.add(sk);
          const pp: any = who && cur.people ? (cur.people as any)[who] : null;
          const nm = pp ? String(pp.name || "Someone") + (pp.location ? " (" + pp.location + ")" : "") : "Someone";
          const CARD_LABEL: Record<string, string> = { first: "first day", d3: "3 days", d7: "7 days", d30: "30 days", d100: "100 days", streak: "streak", matched: "Make a friend match", generic: "general" };
          const where = step === "shout_fb" ? "Facebook" : step === "shout_ig" ? "Instagram" : "a text or other app";
          const tip = step === "shout_ig" ? " Look for an Instagram post tagging @getnearune." : step === "shout_fb" ? " Watch the Nearune page for a share." : "";
          slackFunnel("SHOUT", ":mega: *Shout-out:* " + nm + " tapped Share to " + where + (card ? " (" + CARD_LABEL[card] + " card)" : "") + " · room " + roomId + (cur.origin === "friend" ? " (Make a friend)" : "") + " · " + nowPT() + "." + tip);
        }
      }
      if (cur.funnel && cur.funnel[step]) return json({ ok: true });
      if (step === "invite_share_done") {
        const ppl2: any = cur.people || {};
        const ik2 = (["mark", "nikita"] as const).find((p) => ppl2[p] && ppl2[p].confirmed);
        const via2 = Object.keys(cur.funnel || {}).filter((k) => k.startsWith("invite_via_")).map((k) => k.slice(11)).join(", ");
        const w2 = cur.relationship === "significant_other" ? "their partner" : cur.relationship === "family" ? "a family member" : cur.relationship === "friend" ? "a friend" : cur.relationship === "its_complicated" ? "someone (it's complicated)" : "someone";
        slackFunnel("INVITE", ":love_letter: Invite sent: " + (ik2 ? String(ppl2[ik2].name || "Someone") : "Someone") + " invited " + w2 + (via2 ? " by " + via2 : "") + " · room " + roomId + " · " + nowPT());
      }
      await saveState(roomId, (s) => {
        if (!s.funnel) s.funnel = {};
        if (!s.funnel[step]) s.funnel[step] = new Date().toISOString();
      });
      return json({ ok: true });
    }

    if (req.method === "POST" && restPath === "/api/status") {
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const { who, text } = body || {};
      if (!isPerson(who) || typeof text !== "string") {
        return json({ error: "invalid" }, { status: 400 });
      }
      const trimmed = text.trim().slice(0, 60);
      const state = await saveState(roomId, (s) => {
        s.status[who] = { text: trimmed, at: new Date().toISOString() };
      });
      return json(forClient(state));
    }

    if (req.method === "POST" && restPath === "/api/register") {
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const who = body && body.who;
      const name = typeof body?.name === "string" ? body.name.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) : "";
      // "contact" is either an email or an Instagram handle (older cached
      // clients still send "email", which keeps working).
      const contact =
        typeof body?.contact === "string" ? body.contact.trim().slice(0, 200)
        : typeof body?.email === "string" ? body.email.trim().slice(0, 200) : "";
      const email = isValidEmail(contact) ? contact : "";
      const handle = email ? null : normalizeInstagramHandle(contact);
      const location = typeof body?.location === "string" ? body.location.trim().slice(0, 80) : "";
      const language = typeof body?.language === "string" ? body.language.trim().slice(0, 40) : "";
      const browserTz = typeof body?.tz === "string" ? body.tz.trim().slice(0, 60) : "";
      const relationship =
        body?.relationship === "significant_other" ||
        body?.relationship === "family" ||
        body?.relationship === "friend" ||
        body?.relationship === "its_complicated"
          ? body.relationship
          : undefined;
      const military = body?.military === true;
      // Email / Instagram is optional: a contact that is given must still be
      // valid, but none at all is fine (the person just can't recover the
      // room by email later, so they keep their Nearune link).
      if (!isPerson(who) || !name || (contact && !email && !handle)) {
        return json({ error: "invalid" }, { status: 400 });
      }
      const locBlocked = await isBlockedLocation(location);
      if (locBlocked) return json({ error: "region_unavailable", country: locBlocked }, { status: 403 });
      if (!(await isCityLevelLocation(location))) return json({ error: "city_required" }, { status: 400 });
      flagIfFar(clientIp(req, server), location, name, roomId, "signed up");
      // Optional room name typed by the first person on the setup screen.
      if ((await applySignupRoomName(roomId, body?.roomName)) === "blocked") {
        return json({ error: "inappropriate_name" }, { status: 400 });
      }
      if (!email) {
        // Instagram-handle sign-up: nothing is emailed (there's no address),
        // so there's nothing to confirm and nothing that could be used to
        // spam anyone — an IP limit is enough. The handle is just a label
        // shown to the partner; it can't be verified, which is why this
        // path has no email recovery (see types.ts's PersonProfile.instagram).
        if (!rateLimit("register-ip:" + clientIp(req, server), 10, HOUR)) {
          return json({ error: "rate_limited" }, { status: 429 });
        }
        const curH = await loadState(roomId);
        if (curH.people && curH.people[who] && curH.people[who]!.confirmed) {
          return json({ error: "already_registered" }, { status: 409 });
        }
        const tzH = (await resolveTimezoneFromLocation(location)) || browserTz;
        const stateH = await saveState(roomId, (s) => {
          if (!s.people) s.people = {};
          s.people[who] = { name, location, language, tz: tzH || undefined, confirmed: true, joinedAt: (s.people[who] && s.people[who]!.joinedAt) || new Date().toISOString(), ...(handle ? { instagram: handle } : {}), ...(military ? { military: true } : {}) };
          if (s.pendingConfirm) delete s.pendingConfirm[who];
          if (relationship && !s.relationship) s.relationship = relationship;
        });
        roomSignedUp(roomId);
        return json({ ...forClient(stateH), _viaHandle: true });
      }
      // Two limits: how many confirm emails this visitor can trigger, and
      // how many any single inbox can be sent regardless of who's asking —
      // the second one is what actually stops someone using this as a way
      // to spam a stranger's email address.
      if (!rateLimit("register-ip:" + clientIp(req, server), 10, HOUR) || !rateLimit("register-email:" + email.toLowerCase(), 3, HOUR)) {
        return json({ error: "rate_limited" }, { status: 429 });
      }
      const cur = await loadState(roomId);
      if (cur.people && cur.people[who] && cur.people[who]!.confirmed && cur.people[who]!.emailVerified !== false) {
        return json({ error: "already_registered" }, { status: 409 });
      }
      // The typed location is the source of truth for timezone when it
      // resolves to a real place; the registering device's own timezone is
      // only a fallback (covers an empty/unrecognized location, or the
      // geocoding lookup being unreachable).
      const resolvedTz = await resolveTimezoneFromLocation(location);
      const tz = resolvedTz || browserTz;
      // Re-registering with the same address (Resend confirmation) keeps the
      // same token, so an earlier email's link keeps working instead of
      // being cut off by the newer one.
      const emailHash0 = await hashEmail(email);
      const sameEmailPending =
        cur.people && cur.people[who] && cur.people[who]!.emailHash === emailHash0 && cur.pendingConfirm && cur.pendingConfirm[who];
      const token = sameEmailPending ? cur.pendingConfirm![who]!.token : crypto.randomUUID();
      // Keyed hash only — the address itself is never stored on the person's
      // profile, just this one-way fingerprint (see hashEmail).
      const emailHash = await hashEmail(email);
      const state = await saveState(roomId, (s) => {
        if (!s.people) s.people = {};
        s.people[who] = { name, location, language, tz: tz || undefined, confirmed: true, emailVerified: false, emailHash, joinedAt: (s.people[who] && s.people[who]!.joinedAt) || new Date().toISOString(), ...(military ? { military: true } : {}) };
        if (!s.pendingConfirm) s.pendingConfirm = {};
        const prevPc = s.pendingConfirm[who];
        s.pendingConfirm[who] = {
          token, at: new Date().toISOString(), email,
          reminders: sameEmailPending && prevPc ? prevPc.reminders : undefined,
          remindedAt: sameEmailPending && prevPc ? prevPc.remindedAt : undefined,
        };
        // Only whoever registers first sets this for the room — the second
        // person's own registration (or re-registering after a bounced
        // confirm) never overwrites an already-chosen relationship.
        if (relationship && !s.relationship) s.relationship = relationship;
      });
      roomSignedUp(roomId);
      const confirmUrl = publicOrigin + roomPrefix + "/api/confirm?who=" + who + "&token=" + token;
      // Sent in whichever language this person just picked on the
      // registration form (translateEmailStrings falls back to English,
      // string-by-string, if that language is unset/unrecognized or a
      // translation call fails) — "Hi" and the name are kept separate so
      // the name itself is never run through a translator.
      const [subjT, hiT, setupT, confirmLinkT, step2T, footerT] = await translateEmailStrings(
        [
          "Confirm your Nearune account",
          "Hi",
          "You're almost set up:",
          "Confirm your email",
          "Go to the Nearune link to complete your partner's information",
          "Don't see this arriving right away next time? Check your spam folder.",
        ],
        language
      );
      const r = await sendEmail(
        email,
        subjT,
        "<p>" + hiT + " " + name + ",</p>" +
          "<p>" + setupT + "</p>" +
          "<ol><li><a href=\"" + confirmUrl + "\">" + confirmLinkT + "</a></li>" +
          "<li>" + step2T + "</li></ol>" +
          "<p style=\"color:#888;font-size:0.9em\">" + footerT + "</p>"
      );
      // Lets this person recover their room link later if they lose it.
      addToEmailIndex(emailHash, { roomId, who }).catch(() => {});
      // Same pattern /api/invite already uses below: the link goes back only
      // to the browser that just submitted this request, so exposing it
      // here is no bigger a surface than the invite link already is — and
      // it's what lets registration finish immediately if the email is
      // slow, misdelivered, or (in a sandbox with no email provider
      // configured) never sent at all.
      return json({ ...forClient(state), _emailSent: r.ok, _emailError: r.error, _confirmUrl: confirmUrl });
    }

    if (req.method === "GET" && restPath === "/api/confirm") {
      const who = url.searchParams.get("who") || "";
      const token = url.searchParams.get("token") || "";
      let ok = false;
      if (isPerson(who)) {
        const cur = await loadState(roomId);
        if (cur.pendingConfirm && cur.pendingConfirm[who] && cur.pendingConfirm[who]!.token === token) {
          await saveState(roomId, (s) => {
            if (s.people && s.people[who]) { s.people[who]!.confirmed = true; s.people[who]!.emailVerified = true; }
            if (s.pendingConfirm) delete s.pendingConfirm[who];
          });
          ok = true;
        } else if (cur.people && cur.people[who] && cur.people[who]!.confirmed && cur.people[who]!.emailVerified !== false) {
          // Already confirmed (link clicked twice, or an email app pre-opened
          // it): that's a success, not an expired link.
          ok = true;
        }
      }
      // ?viewer=<who> lets the client auto-select this person as "you" on
      // load — without it, clicking the confirm link in a browser context
      // that doesn't share localStorage with wherever they registered (e.g.
      // an email app's in-app browser) drops them on the "who's here?"
      // picker instead of straight into their next step.
      const backUrl = publicOrigin + roomPrefix + "/" + (ok ? "?viewer=" + who : "");
      const html = ok
        ? "<!doctype html><html><head><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Confirmed</title></head><body style=\"font-family:sans-serif;text-align:center;padding:60px 24px;color:#2B211B\"><h1>Confirmed 🎉</h1><p style=\"font-size:1.15rem;line-height:1.5\">You're all set. Switch back to the <strong>Nearune app</strong> to keep going.</p><p style=\"margin-top:40px;font-size:0.9rem;color:#6F6054\">Using Nearune in your browser instead? <a href=\"" + backUrl + "\" style=\"color:#6F6054\">Continue in browser</a></p></body></html>"
        : "<!doctype html><body style=\"font-family:sans-serif;text-align:center;padding:60px 20px\"><h1>Link expired</h1><p>Request a new one from the app.</p></body>";
      return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
    }

    // The inviter changed the invite's language. Same link; this only sets the
    // language of its preview card and invite page.
    if (req.method === "POST" && restPath === "/api/invite-lang") {
      const body = await readJson(req);
      const who = body && body.who;
      const lang = typeof body?.lang === "string" ? body.lang.trim().slice(0, 40) : "";
      if (!isPerson(who) || !lang || !langCodeForName(lang)) return json({ error: "invalid" }, { status: 400 });
      if (!rateLimit("invite-lang-ip:" + clientIp(req, server), 30, HOUR)) return json({ error: "rate_limited" }, { status: 429 });
      const cur = await loadState(roomId);
      if (!cur.people || !cur.people[who] || !cur.people[who]!.confirmed) return json({ error: "not_confirmed" }, { status: 403 });
      const other: PersonKey = who === "mark" ? "nikita" : "mark";
      await saveState(roomId, (s) => { if (s.pendingInvite && s.pendingInvite[other]) (s.pendingInvite[other] as any).lang = lang; });
      // Warm the translations so the card and page are ready.
      try {
        const lc = langCodeForName(lang)!; const b0 = lc.split("-")[0];
        const tgt = b0 === "zh" || b0 === "pt" ? lc : b0;
        if (!/^(en|gib|tlh)/.test(tgt)) for (const en of INVITE_STRINGS) resolveTranslation(en, tgt, "").catch(() => {});
      } catch {}
      return json({ ok: true });
    }
    if (req.method === "POST" && restPath === "/api/invite") {
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const who = body && body.who;
      const contact =
        typeof body?.contact === "string" ? body.contact.trim().slice(0, 200)
        : typeof body?.email === "string" ? body.email.trim().slice(0, 200) : "";
      // via === "link": no email or handle — just hand back a link (with the
      // room code) for the inviter to send by text, WhatsApp, etc.
      const viaLink = body && body.via === "link";
      const email = viaLink ? "" : isValidEmail(contact) ? contact : "";
      const handle = viaLink || email ? null : normalizeInstagramHandle(contact);
      if (!isPerson(who) || (!viaLink && !email && !handle)) {
        return json({ error: "invalid" }, { status: 400 });
      }
      // Link-only asks (Dec 12) have their own, looser limit: every room page load
      // asks for its link (same link each time; nothing is sent), and sharing the
      // 10-an-hour limit with emails left people who reopened the app, or many
      // phones behind one mobile network address, with no link and no Send button.
      const ipOk = viaLink
        ? rateLimit("invite-link-ip:" + clientIp(req, server), 120, HOUR)
        : rateLimit("invite-ip:" + clientIp(req, server), 10, HOUR);
      if (!ipOk || (email && !rateLimit("invite-email:" + email.toLowerCase(), 3, HOUR))) {
        return json({ error: "rate_limited" }, { status: 429 });
      }
      const cur = await loadState(roomId);
      if (!cur.people || !cur.people[who] || !cur.people[who]!.confirmed) {
        return json({ error: "not_confirmed" }, { status: 403 });
      }
      // Sending an invite BY EMAIL waits until this person's own email is
      // confirmed (keeps unverified sign-ups from emailing strangers).
      // Link and Instagram-handle invites work right away.
      if (email && cur.people[who]!.emailVerified === false) {
        return json({ error: "email_unverified" }, { status: 403 });
      }
      const other: PersonKey = who === "mark" ? "nikita" : "mark";
      if (cur.people[other] && cur.people[other]!.confirmed) {
        return json({ error: "already_registered" }, { status: 409 });
      }
      // 12 hex chars keeps the shareable link short; invites are rate-limited.
      // A resend keeps the same token, so the link in an earlier email or
      // message never stops working just because a newer one was sent.
      // An invite link works for 5 days from when it was made (INVITE_TTL_MS);
      // re-sending it doesn't restart the clock, and an expired one is
      // replaced with a fresh link here.
      const priorInvite = cur.pendingInvite && cur.pendingInvite[other];
      const priorLive = !!(priorInvite && priorInvite.token && Date.now() - Date.parse(priorInvite.at) < INVITE_TTL_MS);
      const token = priorLive ? priorInvite!.token : crypto.randomUUID().replace(/-/g, "").slice(0, 12);
      const madeAt = priorLive ? priorInvite!.at : new Date().toISOString();
      // Today's question for the invite page: only kept if it's one of
      // Nearune's own questions (never free text from the request).
      const qRaw = typeof body?.q === "string" ? body.q.trim().slice(0, 300) : "";
      const qKey = typeof body?.qKey === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.qKey) ? body.qKey : "";
      const q = qRaw && qKey && isKnownQuestion(qRaw) ? qRaw : "";
      const state = await saveState(roomId, (s) => {
        if (!s.pendingInvite) s.pendingInvite = {};
        const base: any = handle
          ? { token, at: madeAt, instagram: handle }
          : viaLink
            ? { token, at: madeAt, link: true }
            : { token, at: madeAt };
        if (q) { base.q = q; base.qKey = qKey; }
        else if (priorLive && priorInvite!.q) { base.q = priorInvite!.q; base.qKey = priorInvite!.qKey; }
        // The language the inviter picked for this invite (a name like "French").
        const bodyLang = typeof body?.lang === "string" ? body.lang.trim().slice(0, 40) : "";
        if (bodyLang && langCodeForName(bodyLang)) base.lang = bodyLang;
        else if (priorLive && (priorInvite as any).lang) base.lang = (priorInvite as any).lang;
        if (priorLive && priorInvite!.openedAt) base.openedAt = priorInvite!.openedAt;
        s.pendingInvite[other] = base;
        // Kept after the link expires, so the admin still knows an invite was made.
        if (!s.funnel) s.funnel = {};
        if (!s.funnel.invite_link_made) s.funnel.invite_link_made = madeAt;
      });
      // Start translating the invite page into the inviter's language now, so
      // the chat app's preview card and the page are ready when the link lands.
      try {
        const meK = other === "mark" ? "nikita" : "mark";
        const lc = langCodeForName(String((state.pendingInvite as any)?.[other]?.lang || (state.people as any)?.[meK]?.language || ""));
        if (lc && !/^(en|gib|tlh)/.test(lc)) {
          const b0 = lc.split("-")[0];
          const tgt = b0 === "zh" || b0 === "pt" ? lc : b0;
          for (const en of INVITE_STRINGS.concat(q ? [q] : [])) resolveTranslation(en, tgt, "").catch(() => {});
        }
      } catch {}
      const inviteUrl = roomId
        ? publicOrigin + "/j/" + roomId + "/" + token
        : publicOrigin + roomPrefix + "/?invite=" + other + "&token=" + token;
      if (viaLink) {
        // The room page asks for its link every time it loads: "again" is that,
        // not a second link and not a tap on Send.
        console.log("[invite] room=" + (roomId || "main") + " via=link " + (priorLive ? "again" : "new"));
        return json({ ...forClient(state), _viaHandle: true, _viaLink: true, _inviteUrl: inviteUrl, _appStoreUrl: Bun.env.APP_STORE_URL || "" });
      }
      if (handle) {
        // Nothing to email — the link goes back to this browser and the
        // inviter sends it themselves (e.g. as an Instagram DM).
        console.log("[invite] room=" + (roomId || "main") + " via=instagram");
        return json({ ...forClient(state), _viaHandle: true, _inviteUrl: inviteUrl, _appStoreUrl: Bun.env.APP_STORE_URL || "" });
      }
      // The invite email (Mark, Dec 9): in the invite's language (the one the
      // inviter picked, else their own), with the full-version line and the
      // room code pointing at "Got an invite?", where the app takes a code.
      const escH = (v: string) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" } as any)[c]);
      const rawName = String(cur.people[who]!.name || "").trim() || "Someone";
      const pq: any = (state.pendingInvite as any)?.[other];
      const qText = pq && pq.q ? String(pq.q) : "";
      const answered = !!(qText && state.answers && pq.qKey && (state.answers as any)[pq.qKey] && (state.answers as any)[pq.qKey][who] && (state.answers as any)[pq.qKey][who].text);
      const EM = [
        "{0} invited you to Nearune",
        "{0} invited you to Nearune: one question a day, just for the two of you. It's free.",
        "{0} answered today's question for you:",
        "Today's question:",
        "Answer yours to see {0}'s.",
        "Get the app to join {0}. It opens right into your room.",
        "Joining by invite gives you the full version of Nearune.",
        "Your room code:",
        "If the app doesn't open {0}'s room, type this code under \"Got an invite?\" when the app opens.",
        "Don't see this arriving right away next time? Check your spam folder.",
      ];
      const emLangName = String(pq?.lang || (cur.people as any)[who]?.language || "");
      let emTr: string[] = EM.slice(), qTr = qText;
      try {
        const got = await Promise.race([
          translateEmailStrings(EM.concat(qText ? [qText] : []), emLangName),
          new Promise<string[]>((r) => setTimeout(() => r([]), 8000)),
        ]);
        if (got.length) {
          // A line that lost the name slot stays in English.
          emTr = EM.map((en, i) => { const o = got[i] || en; return en.includes("{0}") && !o.includes("{0}") ? en : o; });
          if (qText) qTr = got[EM.length] || qText;
        }
      } catch {}
      const L = (i: number) => escH(emTr[i].split("{0}").join(rawName));
      const r = await sendEmail(
        email,
        emTr[0].split("{0}").join(rawName),
        "<p style=\"font-size:16px\">" + L(1) + "</p>" +
          // Today's question, the same as the text invite (answer first).
          (qText ? "<p style=\"font-size:16px\">" + (answered ? L(2) : L(3)) + " <b>“" + escH(qTr) + "”</b>" + (answered ? " " + L(4) : "") + "</p>" : "") +
          // App first (Mark, Dec 8): the store badges are the invite; each goes
          // to the Get Nearune page, then its store, then into this room (see /a/ and /g/).
          "<p style=\"font-size:16px;margin:18px 0 4px\"><b>" + L(5) + "</b></p>" +
          "<p style=\"font-size:16px;margin:0 0 12px\"><b>" + L(6) + "</b></p>" +
          "<p style=\"margin:0 0 6px\"><a href=\"" + inviteUrl.replace("/j/", "/a/") + "\" style=\"display:inline-block;margin:0 10px 8px 0\"><img src=\"" + publicOrigin + "/app-store-badge.png\" width=\"160\" alt=\"Download on the App Store\" style=\"display:block;border:0;height:auto\"></a>" +
          "<a href=\"" + inviteUrl.replace("/j/", "/g/") + "\" style=\"display:inline-block;margin:0 0 8px 0\"><img src=\"" + publicOrigin + "/google-play-badge.png\" width=\"182\" alt=\"Get it on Google Play\" style=\"display:block;border:0;height:auto\"></a></p>" +
          (roomId ? "<p style=\"font-size:14px\">" + L(7) + " <b>" + escH(roomId) + "</b><br>" + L(8) + "</p>" : "") +
          "<p style=\"color:#888;font-size:0.9em\">" + L(9) + "</p>"
      );
      console.log("[invite] room=" + (roomId || "main") + " via=email sent=" + r.ok + (r.ok ? "" : " error=" + JSON.stringify(String(r.error || "").slice(0, 200))));
      return json({ ...forClient(state), _emailSent: r.ok, _emailError: r.error, _inviteUrl: inviteUrl, _appStoreUrl: Bun.env.APP_STORE_URL || "" });
    }

    if (req.method === "POST" && restPath === "/api/accept-invite") {
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const token = typeof body?.token === "string" ? body.token : "";
      const name = typeof body?.name === "string" ? body.name.trim().slice(0, 80) : "";
      const location = typeof body?.location === "string" ? body.location.trim().slice(0, 80) : "";
      const language = typeof body?.language === "string" ? body.language.trim().slice(0, 40) : "";
      const browserTz = typeof body?.tz === "string" ? body.tz.trim().slice(0, 60) : "";
      if (!token || !name) return json({ error: "invalid" }, { status: 400 });
      const locBlocked = await isBlockedLocation(location);
      if (locBlocked) return json({ error: "region_unavailable", country: locBlocked }, { status: 403 });
      if (!(await isCityLevelLocation(location))) return json({ error: "city_required" }, { status: 400 });
      flagIfFar(clientIp(req, server), location, name, roomId, "joined through an invite");
      const cur = await loadState(roomId);
      let who: PersonKey | null = null;
      (["mark", "nikita"] as PersonKey[]).forEach((k) => {
        if (cur.pendingInvite && cur.pendingInvite[k] && cur.pendingInvite[k]!.token === token) who = k;
      });
      if (!who) return json({ error: "invalid_token" }, { status: 400 });
      if (!inviteLive(cur.pendingInvite![who]!)) return json({ error: "invite_expired" }, { status: 410 });
      const resolvedTz = await resolveTimezoneFromLocation(location);
      const tz = resolvedTz || browserTz;
      const state = await saveState(roomId, (s) => {
        if (!s.people) s.people = {};
        const invitedHandle = s.pendingInvite && s.pendingInvite[who!] && s.pendingInvite[who!]!.instagram;
        s.people[who!] = { name, location, language, tz: tz || undefined, confirmed: true, ...(invitedHandle ? { instagram: invitedHandle } : {}) };
        if (s.pendingInvite) delete s.pendingInvite[who!];
        // Keep the used link (Mark, Dec 10): opening it again takes this person back into the room.
        s.usedInvites = Object.assign({}, s.usedInvites || {}, { [token]: { who: who!, at: new Date().toISOString() } });
        (s as any).joinedByInvite = new Date().toISOString();
      });
      console.log("[invite-accepted] room=" + (roomId || "main") + " who=" + who);
      // The invite is used: drop any held copy of it, so the next new install on the
      // same network (someone else in the house) starts fresh instead of a used invite.
      try { let dropped = false; for (const [k, v] of deferredInvites) if (v && typeof v.dest === "string" && v.dest.includes("token=" + token)) { deferredInvites.delete(k); dropped = true; } if (dropped) saveDeferredSoon(); } catch {}
      try { notifyInviteEvent(roomId || "main", "joined", { ...state, pendingInvite: { [who!]: { token } } }, name); } catch {}
      alertedRooms().then((ar) => {
        if (ar.has(roomId)) slackPost(":white_check_mark: FIX WORKED: " + name + " joined room " + roomId + ", one of the rooms that got today's \"send your link again\" alert.", "fix-worked");
      }).catch(() => {});
      // Let the person who sent the invite know their partner is in —
      // otherwise the only way they'd find out is having the app open when
      // the 6s poll happens to catch it. Push only (not email): we never
      // keep a raw email on file past sending the original invite, so
      // there's nothing to email this back to.
      const inviter: PersonKey = who === "mark" ? "nikita" : "mark";
      const inviterSub = state.pushSubs && state.pushSubs[inviter];
      if (inviterSub) {
        const today = todayKeyFor(state);
        sendPush(inviterSub, {
          title: "Your Nearune partner joined!",
          body: name + " just joined Nearune — today's question is ready for you both.",
          badge: unansweredCount(state, today),
          tag: "partner-joined",
        }).then((res) => {
          if (res.gone) {
            saveState(roomId, (s) => {
              if (s.pushSubs) delete s.pushSubs[inviter];
            }).catch(() => {});
          }
        }).catch(() => {});
      }
      return json({ who, ...forClient(state) });
    }

    // The photo puzzle is off in "Make a friend" rooms (strangers).
    if (req.method === "POST" && restPath.startsWith("/api/puzzle-")) {
      if (friendLimited(await loadState(roomId))) return json({ error: "puzzle_disabled" }, { status: 403 });
    }

    if (req.method === "POST" && restPath === "/api/puzzle-batch") {
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const who = body && body.who;
      const items = body && body.items;
      if (!isPerson(who) || !Array.isArray(items) || items.length < 1 || items.length > 10) {
        return json({ error: "invalid" }, { status: 400 });
      }
      const parsed: { id: string; answer: string; question: string; bytes: Uint8Array }[] = [];
      for (const item of items) {
        const dataUrl = item && item.dataUrl;
        const answer = item && item.answer;
        const question = item && item.question;
        const match = typeof dataUrl === "string" ? dataUrl.match(/^data:image\/jpeg;base64,(.+)$/) : null;
        const trimmedAnswer = typeof answer === "string" ? answer.trim().slice(0, 200) : "";
        const trimmedQuestion = typeof question === "string" ? question.trim().slice(0, 200) : "";
        if (!match || !trimmedAnswer || !trimmedQuestion) return json({ error: "invalid" }, { status: 400 });
        let bytes: Uint8Array;
        try {
          bytes = Buffer.from(match[1], "base64");
        } catch {
          return json({ error: "invalid" }, { status: 400 });
        }
        if (bytes.length > 6 * 1024 * 1024) return json({ error: "too_large" }, { status: 400 });
        parsed.push({ id: crypto.randomUUID(), answer: trimmedAnswer, question: trimmedQuestion, bytes });
      }
      const current = await loadState(roomId);
      // A new batch can be loaded once the current picture is finished (solved
      // or every piece unlocked) and nothing is still queued behind it.
      const curRevealed = !!current.puzzleCurrentId && (!!current.puzzleSolved || puzzleUnlockedCount(current) >= puzzleTotal(current));
      const curQueued = !!(current.puzzleQueue && current.puzzleQueue.length > 0);
      if (curQueued || (current.puzzleCurrentId && !curRevealed)) {
        return json({ error: "in_progress" }, { status: 409 });
      }
      const details = await Promise.all(parsed.map((p) => moderateContentDetail({ image: p.bytes, text: p.question + " " + p.answer })));
      const verdicts = details.map((d) => d.verdict);
      const bad = details.find((d) => d.verdict === "blocked");
      if (bad) return blockedResponse(roomId, "puzzle", bad);
      if (verdicts.indexOf("unavailable") >= 0) return json({ error: "moderation_unavailable" }, { status: 503 });
      for (const p of parsed) {
        if (useS3 && s3) {
          await s3.file(puzzleImageKey(roomId, p.id)).write(p.bytes, { type: "image/jpeg" });
        } else {
          await Bun.write(localPuzzlePath(roomId, p.id), p.bytes);
        }
      }
      const state = await saveState(roomId, (s) => {
        const first = parsed[0];
        const rest = parsed.slice(1).map((p) => ({ id: p.id, answer: p.answer, question: p.question }));
        s.puzzleCurrentId = first.id;
        s.puzzleAnswer = first.answer;
        if (first.question) s.puzzleQuestion = first.question; else delete s.puzzleQuestion;
        s.puzzleSetBy = who;
        s.puzzleRoundStartDate = todayKeyFor(s);
        s.puzzleBonusCredits = 0;
        delete s.puzzleRoundBase;
        s.puzzleSolved = false;
        s.puzzlePendingBonus = false;
        s.puzzleQueue = rest;
        s.puzzleQueueBy = who;
        s.puzzleQueueAt = new Date().toISOString();
        s.puzzleQueueTotal = parsed.length;
        delete s.puzzleLastGuessDate;
        delete s.puzzleLastGuessBy;
        delete s.puzzleLastGuessText;
        delete s.puzzleLastGuessCorrect;
      });
      recordRoomUse(roomId, "puzzle_uploaded");
      return json(forClient(state));
    }

    if (req.method === "POST" && restPath === "/api/puzzle-place") {
      if (!rateLimit("puzzle-place:" + roomId, 40, HOUR)) return json({ place: null });
      const body = await readJson(req);
      const m = body && typeof body.dataUrl === "string" ? body.dataUrl.match(/^data:image\/jpeg;base64,(.+)$/) : null;
      if (!m) return json({ place: null });
      let bytes: Uint8Array;
      try { bytes = Buffer.from(m[1], "base64"); } catch { return json({ place: null }); }
      if (bytes.length < 200) return json({ place: null });
      return json({ place: await guessPlaceFromImage(bytes) });
    }

    // Never Have I Ever: answer the current phrase. "round" guards against a
    // stale tab answering a phrase that has already moved on.
    if (req.method === "POST" && restPath === "/api/nhie-vote") {
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const { who, choice, round } = body || {};
      if (!isPerson(who) || (choice !== "never" && choice !== "have")) return json({ error: "invalid" }, { status: 400 });
      const state = await saveState(roomId, (s) => {
        if (!s.nhie) s.nhie = newRound(undefined, roomRelationship(s));
        if (s.nhie.round !== round) return;
        if (!s.nhie.votes) s.nhie.votes = {};
        s.nhie.votes[who] = choice;
      });
      recordRoomUse(roomId, "nhie_vote");
      return json(forClient(state));
    }

    // Starts the next phrase. Only moves on once both have answered (or when
    // there is no round yet), and only from the round the caller was looking
    // at, so two quick taps never skip a phrase.
    if (req.method === "POST" && restPath === "/api/nhie-next") {
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const { who, round } = body || {};
      if (!isPerson(who)) return json({ error: "invalid" }, { status: 400 });
      const state = await saveState(roomId, (s) => {
        if (!s.nhie) { s.nhie = newRound(undefined, roomRelationship(s)); return; }
        const v = s.nhie.votes || {};
        if (s.nhie.round === round && v.mark && v.nikita) s.nhie = newRound(s.nhie, roomRelationship(s));
      });
      return json(forClient(state));
    }

    // Never Have I Ever: a short note on a revealed round (current one once
    // both have answered, or any past one).
    if (req.method === "POST" && restPath === "/api/nhie-comment") {
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const { who, round, text } = body || {};
      const trimmed = typeof text === "string" ? text.trim().slice(0, 300) : "";
      if (!isPerson(who) || !Number.isInteger(round) || round < 1 || !trimmed) return json({ error: "invalid" }, { status: 400 });
      const blockedN = await moderate(roomId, who, "nhie-comment", trimmed, body.confirmFlagged === true);
      if (blockedN) return blockedN;
      const state = await saveState(roomId, (s) => {
        if (!s.nhie || round > s.nhie.round) return;
        const v = s.nhie.votes || {};
        if (round === s.nhie.round && !v[who as PersonKey]) return;
        if (!s.nhie.comments) s.nhie.comments = {};
        const list = s.nhie.comments[String(round)] || (s.nhie.comments[String(round)] = []);
        if (list.length >= 50) return;
        list.push({ who, text: trimmed, at: new Date().toISOString() });
      });
      return json(forClient(state));
    }

    if (req.method === "POST" && restPath === "/api/badge-sync") {
      // Self-heal for the native app-icon badge: the clear/set push is only
      // sent at the moment an answer lands, and if it is missed the icon
      // stays wrong. The open app asks for a resend of the true count.
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const who = body && body.who;
      if (!isPerson(who)) return json({ error: "invalid" }, { status: 400 });
      if (!rateLimit("badge-sync:" + roomId + ":" + who, 20, 10 * 60 * 1000)) return json({ ok: true, skipped: true });
      const cur = await loadState(roomId);
      const sub = cur.pushSubs && cur.pushSubs[who];
      if (!anyPushConfigured || !sub || sub.kind !== "apns") return json({ ok: true, skipped: true });
      const count = unansweredCount(cur, todayKeyFor(cur));
      sendPush(sub, { title: "", body: "", badge: count, tag: "badge-sync", silent: true })
        .then((res) => {
          if (res.gone) {
            saveState(roomId, (s) => { if (s.pushSubs) delete s.pushSubs[who]; }).catch(() => {});
          }
        })
        .catch(() => {});
      return json({ ok: true, count });
    }

    if (req.method === "POST" && restPath === "/api/puzzle-edit") {
      // The person who set the current picture can fix its question/answer
      // until it is solved. The answer stays server-side (never sent back).
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const who = body && body.who;
      const q = typeof body?.question === "string" ? body.question.trim().slice(0, 200) : "";
      const a = typeof body?.answer === "string" ? body.answer.trim().slice(0, 200) : "";
      if (!isPerson(who) || !q || !a) return json({ error: "invalid" }, { status: 400 });
      const cur = await loadState(roomId);
      if (!cur.puzzleCurrentId || cur.puzzleSetBy !== who) return json({ error: "not_setter" }, { status: 403 });
      if (cur.puzzleSolved) return json({ error: "already_solved" }, { status: 409 });
      const verdict = await moderateContent({ text: q + " " + a });
      if (verdict === "blocked") return json({ error: "inappropriate" }, { status: 422 });
      if (verdict === "unavailable") return json({ error: "moderation_unavailable" }, { status: 503 });
      const state = await saveState(roomId, (s) => {
        if (s.puzzleCurrentId && s.puzzleSetBy === who && !s.puzzleSolved) {
          s.puzzleQuestion = q;
          s.puzzleAnswer = a;
        }
      });
      return json(forClient(state));
    }

    if (req.method === "POST" && restPath === "/api/puzzle-advance") {
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const who = body && body.who;
      if (!isPerson(who)) return json({ error: "invalid" }, { status: 400 });
      const state = await saveState(roomId, (s) => {
        advanceQueue(s);
      });
      return json(forClient(state));
    }

    if (req.method === "POST" && restPath === "/api/voice-sample") {
      // Cloning costs real money per call and a bad actor could otherwise
      // hammer this — capped well above any legitimate re-recording need.
      if (!rateLimit("voice-sample:" + roomId, 10, 24 * HOUR)) {
        return json({ error: "rate_limited" }, { status: 429 });
      }
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const who = body && body.who;
      const dataUrl = body && body.dataUrl;
      if (!isPerson(who) || typeof dataUrl !== "string") return json({ error: "invalid" }, { status: 400 });
      // Same checks the morning QA runs (parseVoiceSample in voice.ts).
      const sample = parseVoiceSample(dataUrl);
      if (!sample.ok) return json({ error: sample.error }, { status: 400 });
      const mimeType = sample.mimeType;
      const bytes = sample.bytes;
      const existing = await loadState(roomId);
      const oldVoiceId = existing.people && existing.people[who] && existing.people[who]!.voiceId;
      const label = "nearune-" + (roomId || "legacy") + "-" + who;
      const result = await cloneVoice(bytes, mimeType, label);
      if (!result.ok) return json({ error: result.error }, { status: 502 });
      const state = await saveState(roomId, (s) => {
        if (!s.people) s.people = {};
        if (!s.people[who]) s.people[who] = { name: "", location: "", language: "", confirmed: true };
        s.people[who]!.voiceId = result.voiceId;
        s.people[who]!.voiceAt = new Date().toISOString();
      });
      // Tell the partner (first recording only): the moment that brings
      // them back to tap 🔊.
      const vOther: PersonKey = who === "mark" ? "nikita" : "mark";
      const vSub = !oldVoiceId && anyPushConfigured && state.pushSubs ? state.pushSubs[vOther] : null;
      if (vSub && state.people?.[vOther]?.confirmed) {
        const nm = state.people?.[who]?.name || "Your partner";
        sendPush(vSub, { title: nm + " recorded their voice \uD83C\uDF99\uFE0F", body: "Tap \uD83D\uDD0A on " + nm + "'s answer to hear it in their own voice.", tag: "voice-recorded", url: "/r/" + roomId + "/" } as any)
          .then((res) => { if (res.gone) saveState(roomId, (s2) => { if (s2.pushSubs) delete s2.pushSubs[vOther]; }).catch(() => {}); })
          .catch(() => {});
        console.log(`[voice] room=${roomId} partner notified`);
      }
      // Old clone is no longer referenced by anything — clean it up at the
      // provider rather than letting clones accumulate there forever.
      if (oldVoiceId && oldVoiceId !== result.voiceId) deleteVoice(oldVoiceId).catch(() => {});
      recordRoomUse(roomId, "voice_recorded");
      return json(forClient(state));
    }

    // Clears a saved voice sample without recording a new one — e.g. the
    // sample on file was recorded by the wrong person (device identity was
    // on someone else's slot at the time) and needs to come off entirely
    // rather than being replaced with another recording right away. Once
    // cleared, speak/speakAs fall back to the plain default voice until
    // that person records a real sample of their own.
    if (req.method === "POST" && restPath === "/api/voice-sample-delete") {
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const who = body && body.who;
      if (!isPerson(who)) return json({ error: "invalid" }, { status: 400 });
      const existing = await loadState(roomId);
      const oldVoiceId = existing.people && existing.people[who] && existing.people[who]!.voiceId;
      const state = await saveState(roomId, (s) => {
        if (s.people && s.people[who]) delete s.people[who]!.voiceId;
      });
      if (oldVoiceId) deleteVoice(oldVoiceId).catch(() => {});
      return json(forClient(state));
    }

    // SANDBOX EXPERIMENT: "share a recent photo" — one photo per person,
    // overwritten each time (see storage.ts's photoKey/PersonProfile.photoAt),
    // same resize-client-side-then-base64-POST approach as /api/voice-sample
    // and /api/puzzle-batch above.
    // Photo sharing is off in "Make a friend" rooms (strangers).
    if (req.method === "POST" && (restPath === "/api/photo-upload" || restPath === "/api/photo-caption" || restPath === "/api/video-upload")) {
      if (friendLimited(await loadState(roomId))) return json({ error: "photos_disabled" }, { status: 403 });
    }

    if (req.method === "POST" && restPath === "/api/photo-upload") {
      if (!rateLimit("photo-upload:" + roomId, 30, HOUR)) {
        return json({ error: "rate_limited" }, { status: 429 });
      }
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const who = body && body.who;
      const dataUrl = body && body.dataUrl;
      if (!isPerson(who) || typeof dataUrl !== "string") return json({ error: "invalid" }, { status: 400 });
      const match = dataUrl.match(/^data:image\/jpeg;base64,(.+)$/);
      if (!match) return json({ error: "invalid" }, { status: 400 });
      let bytes: Uint8Array;
      try {
        bytes = Buffer.from(match[1], "base64");
      } catch {
        return json({ error: "invalid" }, { status: 400 });
      }
      if (bytes.length < 200) return json({ error: "invalid" }, { status: 400 });
      if (bytes.length > 6 * 1024 * 1024) return json({ error: "too_large" }, { status: 400 });
      {
        const capText = typeof body.caption === "string" ? body.caption.trim().slice(0, 200) : "";
        const md = await moderateContentDetail({ image: bytes, text: capText });
        const verdict = md.verdict;
        if (verdict === "blocked") return blockedResponse(roomId, "photo", md);
        if (verdict === "unavailable") return json({ error: "moderation_unavailable" }, { status: 503 });
      }
      if (useS3 && s3) {
        await s3.file(photoKey(roomId, who)).write(bytes, { type: "image/jpeg" });
      } else {
        await Bun.write(localPhotoPath(roomId, who), bytes);
      }
      const state = await saveState(roomId, (s) => {
        if (!s.people) s.people = {};
        if (!s.people[who]) s.people[who] = { name: "", location: "", language: "", confirmed: true };
        s.people[who]!.photoAt = new Date().toISOString();
        const cap = typeof body.caption === "string" ? body.caption.trim().slice(0, 200) : "";
        if (cap) s.people[who]!.photoCaption = cap; else delete s.people[who]!.photoCaption;
        delete s.people[who]!.photoKind;
        delete s.people[who]!.videoType;
      });
      deleteSharedVideo(roomId, who).catch(() => {});
      return json(forClient(state));
    }

    // Share a video instead of a photo (same one-per-person slot). Sent as a
    // form: the video file, plus up to 3 still frames the phone took from it
    // (start, middle, end). Every frame and the comment are checked by the
    // same moderation as photos; the first frame becomes the thumbnail.
    if (req.method === "POST" && restPath === "/api/video-upload") {
      if (!rateLimit("photo-upload:" + roomId, 30, HOUR)) {
        return json({ error: "rate_limited" }, { status: 429 });
      }
      let form: FormData;
      try { form = await req.formData(); } catch { return json({ error: "invalid" }, { status: 400 }); }
      const who = String(form.get("who") || "");
      if (!isPerson(who)) return json({ error: "invalid" }, { status: 400 });
      const video = form.get("video");
      if (!video || typeof video === "string") return json({ error: "invalid" }, { status: 400 });
      const vType = String((video as File).type || "video/mp4").split(";")[0];
      if (!/^video\/[a-z0-9.+-]+$/i.test(vType)) return json({ error: "invalid" }, { status: 400 });
      if ((video as File).size < 1000) return json({ error: "invalid" }, { status: 400 });
      if ((video as File).size > 60 * 1024 * 1024) return json({ error: "too_large" }, { status: 400 });
      const frames: Uint8Array[] = [];
      for (const f of form.getAll("frame")) {
        if (f && typeof f !== "string" && (f as File).size > 200 && (f as File).size < 4 * 1024 * 1024) frames.push(new Uint8Array(await (f as File).arrayBuffer()));
      }
      if (!frames.length) return json({ error: "invalid" }, { status: 400 });
      const capText = String(form.get("caption") || "").trim().slice(0, 200);
      for (let i = 0; i < Math.min(frames.length, 3); i++) {
        const md = await moderateContentDetail({ image: frames[i], text: i === 0 ? capText : "" });
        const verdict = md.verdict;
        if (verdict === "blocked") return blockedResponse(roomId, "video", md);
        if (verdict === "unavailable") return json({ error: "moderation_unavailable" }, { status: 503 });
      }
      const vBytes = new Uint8Array(await (video as File).arrayBuffer());
      if (useS3 && s3) {
        await s3.file(videoKey(roomId, who)).write(vBytes, { type: vType });
        await s3.file(photoKey(roomId, who)).write(frames[0], { type: "image/jpeg" });
      } else {
        await Bun.write(localVideoPath(roomId, who), vBytes);
        await Bun.write(localPhotoPath(roomId, who), frames[0]);
      }
      const state = await saveState(roomId, (s) => {
        if (!s.people) s.people = {};
        if (!s.people[who]) s.people[who] = { name: "", location: "", language: "", confirmed: true };
        s.people[who]!.photoAt = new Date().toISOString();
        s.people[who]!.photoKind = "video";
        s.people[who]!.videoType = vType;
        delete s.people[who]!.videoV;
        if (capText) s.people[who]!.photoCaption = capText; else delete s.people[who]!.photoCaption;
      });
      // Convert in the background so the sender doesn't wait; the original
      // plays meanwhile on phones that support it.
      const sharedAt = state.people && state.people[who] ? state.people[who]!.photoAt || "" : "";
      convertSharedVideo(roomId, who, sharedAt, vBytes).catch((e) => console.log("[video] convert failed: " + (e?.message || e)));
      return json(forClient(state));
    }

    // Who the room is for (partner, family, friend...), chosen on the invite
    // card now that sign-up only asks for a name and city. Picks the daily
    // question set. Can be changed until the invited person joins.
    // Vote on tomorrow's question (0..3 among the next 4 scheduled ones).
    // Only tomorrow can be voted on, so a day's question is fixed once it starts.
    if (req.method === "POST" && restPath === "/api/qvote") {
      const body = await readJson(req);
      const who = body && body.who;
      const pick = body && body.pick;
      if (!isPerson(who) || typeof pick !== "number" || !Number.isInteger(pick) || pick < 0 || pick > 3 || typeof body.date !== "string") return json({ error: "invalid" }, { status: 400 });
      const cur = await loadState(roomId);
      if (!cur.people || !cur.people[who] || !cur.people[who]!.confirmed || cur.closed) return json({ error: "invalid" }, { status: 400 });
      const t0 = todayKeyFor(cur).split("-").map(Number);
      const tm = new Date(Date.UTC(t0[0], t0[1] - 1, t0[2]) + 86400000);
      const tomorrow = tm.getUTCFullYear() + "-" + String(tm.getUTCMonth() + 1).padStart(2, "0") + "-" + String(tm.getUTCDate()).padStart(2, "0");
      if (body.date !== tomorrow) return json({ error: "closed", tomorrow }, { status: 409 });
      if (!rateLimit("qvote:" + roomId, 60, HOUR)) return json({ error: "rate_limited" }, { status: 429 });
      const st = await saveState(roomId, (s) => {
        s.qvotes = s.qvotes || {};
        // Keep only recent days (a few weeks is plenty for the schedule).
        for (const k of Object.keys(s.qvotes)) if (k < "2026-01-01") delete s.qvotes[k];
        const day = (s.qvotes[tomorrow] = s.qvotes[tomorrow] || {});
        day[who] = { pick, at: new Date().toISOString() };
      });
      console.log(`[qvote] room=${roomId} pick=${pick}`);
      return json(forClient(st));
    }

    // Settings: which language buttons and labels show in, per person.
    if (req.method === "POST" && restPath === "/api/ui-lang") {
      const body = await readJson(req);
      const mode = body && body.mode;
      if (!isPerson(body?.who) || !["own", "en", "both"].includes(mode)) return json({ error: "invalid" }, { status: 400 });
      const st = await saveState(roomId, (s) => { if (s.people && s.people[body.who]) s.people[body.who]!.uiLang = mode; });
      return json(forClient(st));
    }

    // Question depth (Mark, Dec 1): Light, Everyday or Deep, from the room's
    // next day on. Either person can change it; the other gets a push and a
    // note in the room. Make a friend rooms only once they've become friends.
    if (req.method === "POST" && restPath === "/api/question-depth") {
      const body = await readJson(req);
      const level = body && body.level;
      if (!isPerson(body?.who) || !["light", "everyday", "deep"].includes(level)) return json({ error: "invalid" }, { status: 400 });
      const cur = await loadState(roomId);
      if (cur.origin === "friend" && !(cur as any).friendsAt) return json({ error: "not_yet" }, { status: 400 });
      const today = todayKeyFor(cur);
      const t0 = Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10)) + 24 * 60 * 60 * 1000;
      const d = new Date(t0);
      const from = d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") + "-" + String(d.getUTCDate()).padStart(2, "0");
      const who = body.who as PersonKey;
      const st = await saveState(roomId, (s) => {
        const keep = (s.depthChanges || []).filter((c) => c.from < from);
        keep.push({ from, level, by: who, at: new Date().toISOString() });
        s.depthChanges = keep;
      });
      console.log("[question-depth] room=" + roomId + " by=" + who + " level=" + level + " from=" + from);
      const other: PersonKey = who === "mark" ? "nikita" : "mark";
      const sub: any = st.pushSubs && st.pushSubs[other];
      const meName = String((st.people && st.people[who] && st.people[who]!.name) || "Your person");
      if (sub && st.people && st.people[other] && st.people[other]!.confirmed) {
        const label = level === "deep" ? "Deep" : level === "light" ? "Light" : "Everyday";
        sendPush(sub, { title: meName + " picked " + label + " questions", body: "Your questions switch to " + label + " starting tomorrow.", tag: "question-depth", url: "/r/" + roomId + "/" } as any)
          .then((res: any) => { if (res && res.gone) saveState(roomId, (s) => { if (s.pushSubs) delete s.pushSubs[other]; }).catch(() => {}); })
          .catch(() => {});
      }
      return json(forClient(st));
    }

    if (req.method === "POST" && restPath === "/api/relationship") {
      const body = await readJson(req);
      const rel = body && body.relationship;
      if (!isPerson(body?.who) || !["significant_other", "family", "friend", "its_complicated"].includes(rel)) return json({ error: "invalid" }, { status: 400 });
      const cur = await loadState(roomId);
      if (cur.origin === "friend") return json({ error: "invalid" }, { status: 400 });
      const bothIn = cur.people && cur.people.mark && cur.people.mark.confirmed && cur.people.nikita && cur.people.nikita.confirmed;
      if (bothIn && cur.relationship) return json(forClient(cur));
      const st = await saveState(roomId, (s) => { s.relationship = rel; });
      return json(forClient(st));
    }

    // "Remind me tonight/tomorrow" after closing the share screen without
    // sending (Mark, Dec 2). One reminder, between 30 minutes and a day out.
    if (req.method === "POST" && restPath === "/api/invite-remind-me") {
      const body = await readJson(req);
      if (!isPerson(body?.who)) return json({ error: "invalid" }, { status: 400 });
      const at = Date.parse(String(body?.at || ""));
      const now = Date.now();
      if (!isFinite(at) || at < now + 25 * 60 * 1000 || at > now + 26 * 60 * 60 * 1000) return json({ error: "invalid" }, { status: 400 });
      const cur = await loadState(roomId);
      if (cur.origin === "friend" || !cur.people?.[body.who]?.confirmed) return json({ error: "invalid" }, { status: 400 });
      await saveState(roomId, (s) => { (s as any).inviteRemindMe = { who: body.who, at: new Date(at).toISOString() }; });
      console.log("[invite-remind-me] room=" + roomId + " at=" + new Date(at).toISOString());
      return json({ ok: true });
    }

    // Share a link (one per person, replaced each time) with an optional
    // comment. Off in "Make a friend" rooms, like photos. The link and the
    // comment go through the same text moderation as photo comments.
    if (req.method === "POST" && (restPath === "/api/link-share" || restPath === "/api/link-delete")) {
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const who = body.who;
      if (!isPerson(who)) return json({ error: "invalid" }, { status: 400 });
      if (restPath === "/api/link-delete") {
        const st = await saveState(roomId, (s) => {
          if (s.people && s.people[who]) { delete s.people[who]!.linkUrl; delete s.people[who]!.linkNote; delete s.people[who]!.linkAt; }
        });
        return json(forClient(st));
      }
      if (friendLimited(await loadState(roomId))) return json({ error: "links_disabled" }, { status: 403 });
      if (!rateLimit("link-share:" + roomId, 30, HOUR)) return json({ error: "rate_limited" }, { status: 429 });
      let raw = typeof body.url === "string" ? body.url.trim() : "";
      if (raw && !/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = "https://" + raw;
      let u: URL;
      try { u = new URL(raw); } catch { return json({ error: "bad_link" }, { status: 400 }); }
      if ((u.protocol !== "https:" && u.protocol !== "http:") || !u.hostname.includes(".") || raw.length > 600) return json({ error: "bad_link" }, { status: 400 });
      const note = typeof body.note === "string" ? body.note.trim().slice(0, 200) : "";
      const verdict = await moderateContent({ text: (note ? note + "\n" : "") + "Link: " + u.toString() });
      if (verdict === "blocked") return json({ error: "inappropriate" }, { status: 422 });
      if (verdict === "unavailable") return json({ error: "moderation_unavailable" }, { status: 503 });
      const st = await saveState(roomId, (s) => {
        if (!s.people) s.people = {};
        if (!s.people[who]) s.people[who] = { name: "", location: "", language: "", confirmed: true };
        s.people[who]!.linkUrl = u.toString();
        s.people[who]!.linkAt = new Date().toISOString();
        if (note) s.people[who]!.linkNote = note; else delete s.people[who]!.linkNote;
      });
      return json(forClient(st));
    }

    // Streams a shared video. Phones fetch video in pieces (byte ranges),
    // and iPhones won't play a video whose server ignores those requests.
    if (req.method === "GET" && restPath === "/api/video") {
      const who = url.searchParams.get("who") || "";
      if (!isPerson(who)) return new Response("Not found", { status: 404 });
      try {
        const st = await loadState(roomId);
        const vType = (st.people && st.people[who] && st.people[who]!.videoType) || "video/mp4";
        const file: any = useS3 && s3 ? s3.file(videoKey(roomId, who)) : Bun.file(localVideoPath(roomId, who));
        if (!(await file.exists())) return new Response("Not found", { status: 404 });
        const size: number = useS3 && s3 ? (await file.stat()).size : file.size;
        const baseHeaders: Record<string, string> = { "content-type": vType, "accept-ranges": "bytes", "cache-control": "private, max-age=31536000, immutable" };
        const range = req.headers.get("range");
        const m = range && range.match(/^bytes=(\d*)-(\d*)$/);
        if (m && (m[1] || m[2])) {
          let start = m[1] ? parseInt(m[1], 10) : Math.max(0, size - parseInt(m[2], 10));
          let end = m[1] && m[2] ? parseInt(m[2], 10) : size - 1;
          if (!m[1]) end = size - 1;
          end = Math.min(end, size - 1);
          if (start > end || start >= size) return new Response(null, { status: 416, headers: { "content-range": "bytes */" + size } });
          const chunk = await file.slice(start, end + 1).arrayBuffer();
          return new Response(chunk, { status: 206, headers: { ...baseHeaders, "content-range": "bytes " + start + "-" + end + "/" + size, "content-length": String(end - start + 1) } });
        }
        return new Response(file.stream ? file.stream() : await file.arrayBuffer(), { headers: { ...baseHeaders, "content-length": String(size) } });
      } catch {
        return new Response("Not found", { status: 404 });
      }
    }

    // Edit the comment under an already-shared photo.
    if (req.method === "POST" && restPath === "/api/photo-caption") {
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const who = body.who;
      if (!isPerson(who) || typeof body.caption !== "string") return json({ error: "invalid" }, { status: 400 });
      const cap = body.caption.trim().slice(0, 200);
      if (cap) {
        const verdict = await moderateContent({ text: cap });
        if (verdict === "blocked") return json({ error: "inappropriate" }, { status: 422 });
        if (verdict === "unavailable") return json({ error: "moderation_unavailable" }, { status: 503 });
      }
      const state = await saveState(roomId, (s) => {
        if (s.people && s.people[who] && s.people[who]!.photoAt) {
          if (cap) s.people[who]!.photoCaption = cap; else delete s.people[who]!.photoCaption;
        }
      });
      return json(forClient(state));
    }

    // Removes a shared photo without replacing it — same idea as
    // /api/voice-sample-delete above.
    if (req.method === "POST" && restPath === "/api/photo-delete") {
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const who = body && body.who;
      if (!isPerson(who)) return json({ error: "invalid" }, { status: 400 });
      const state = await saveState(roomId, (s) => {
        if (s.people && s.people[who]) { delete s.people[who]!.photoAt; delete s.people[who]!.photoCaption; delete s.people[who]!.photoKind; delete s.people[who]!.videoType; }
      });
      deleteSharedVideo(roomId, who).catch(() => {});
      try {
        if (useS3 && s3) await s3.file(photoKey(roomId, who)).delete();
        else await Bun.file(localPhotoPath(roomId, who)).delete();
      } catch {}
      return json(forClient(state));
    }

    if (req.method === "GET" && restPath === "/api/photo") {
      const who = url.searchParams.get("who") || "";
      if (!isPerson(who)) return new Response("Not found", { status: 404 });
      try {
        if (useS3 && s3) {
          const file = s3.file(photoKey(roomId, who));
          if (!(await file.exists())) return new Response("Not found", { status: 404 });
          const bytes = await file.arrayBuffer();
          return new Response(bytes, {
            headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=31536000, immutable" },
          });
        } else {
          const f = Bun.file(localPhotoPath(roomId, who));
          if (!(await f.exists())) return new Response("Not found", { status: 404 });
          const bytes = await f.arrayBuffer();
          return new Response(bytes, {
            headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=31536000, immutable" },
          });
        }
      } catch {
        return new Response("Not found", { status: 404 });
      }
    }

    if (req.method === "POST" && restPath === "/api/speak") {
      // Each call is a real text-to-speech request against a paid API — cap
      // it well above normal use (someone tapping 🔊 on every line of a long
      // conversation) without making it a hard wall for ordinary use.
      if (!rateLimit("speak:" + roomId, 120, HOUR)) {
        return json({ error: "rate_limited" }, { status: 429 });
      }
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const who = body && body.who;
      const text = typeof (body && body.text) === "string" ? body.text.slice(0, 2000).trim() : "";
      if (!text) return json({ error: "invalid" }, { status: 400 });
      const current = await loadState(roomId);
      const person = isPerson(who) && current.people ? current.people[who] : undefined;
      // Their own recorded voice, or a stock voice until they record one.
      let voiceId = person && person.voiceId;
      const own = !!voiceId;
      if (!voiceId) voiceId = await defaultVoiceId(person && person.name ? await voiceGenderForName(person.name) : "neutral");
      const audio = await synthesizeSpeech(text, voiceId);
      if (!audio) return json({ error: "synth_failed" }, { status: 502 });
      recordRoomUse(roomId, "voice_played");
      return new Response(audio, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store", "x-nearune-voice": own ? "own" : "stock" } });
    }

    if (req.method === "POST" && restPath === "/api/puzzle-guess") {
      const body = await readJson(req);
      if (!body) return json({ error: "bad_json" }, { status: 400 });
      const { who, text } = body || {};
      if (!isPerson(who) || typeof text !== "string" || !text.trim()) {
        return json({ error: "invalid" }, { status: 400 });
      }
      const trimmed = text.trim().slice(0, 120);
      const today = todayKeyFor(await loadState(roomId));

      // guessMatches() (exact/substring) is the fast, free first check.
      // aiGuessMatches() is the generous fallback — catches a paraphrase,
      // synonym, or typo-past-what-substring-forgives that's still clearly
      // the right answer. It's a network call, so it has to happen here,
      // before the atomic save below, rather than inside saveState()'s
      // synchronous mutator. If the puzzle changes out from under us
      // between this peek and the save (new photo loaded, guess already
      // answered elsewhere), the guard checks inside the mutator still
      // protect against a guess landing on the wrong puzzle — that one
      // unlucky request just falls back to the plain guessMatches() check,
      // same as before this existed.
      const peeked = await loadState(roomId);
      const peekedAnswer = peeked.puzzleAnswer;
      let correct = peekedAnswer ? guessMatches(trimmed, peekedAnswer) : false;
      if (!correct && peekedAnswer) {
        const aiVerdict = await aiGuessMatches(trimmed, peekedAnswer);
        if (aiVerdict === true) correct = true;
      }

      let rejected = false;
      const state = await saveState(roomId, (s) => {
        if (!s.puzzleAnswer || s.puzzleSolved || puzzleUnlockedCount(s) >= puzzleTotal(s)) return;
        if (s.puzzleSetBy && who === s.puzzleSetBy) { rejected = true; return; }
        if (s.puzzleLastGuessDate === today) return;
        const finalCorrect = s.puzzleAnswer === peekedAnswer ? correct : guessMatches(trimmed, s.puzzleAnswer);
        s.puzzleLastGuessDate = today;
        s.puzzleLastGuessBy = who;
        s.puzzleLastGuessText = trimmed;
        s.puzzleLastGuessCorrect = finalCorrect;
        if (finalCorrect) {
          s.puzzleSolved = true;
          s.puzzleSolvedCount = (s.puzzleSolvedCount || 0) + 1;
          s.puzzlePendingBonus = true;
        }
      });
      if (rejected) return json({ error: "setter_cannot_guess" }, { status: 403 });
      return json(forClient(state));
    }

    if (req.method === "GET" && restPath === "/api/puzzle-image") {
      const id = url.searchParams.get("id") || "";
      if (!/^[a-zA-Z0-9-]+$/.test(id)) return new Response("Not found", { status: 404 });
      try {
        if (useS3 && s3) {
          const file = s3.file(puzzleImageKey(roomId, id));
          if (!(await file.exists())) return new Response("Not found", { status: 404 });
          const bytes = await file.arrayBuffer();
          return new Response(bytes, {
            headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=31536000, immutable" },
          });
        } else {
          const f = Bun.file(localPuzzlePath(roomId, id));
          if (!(await f.exists())) return new Response("Not found", { status: 404 });
          const bytes = await f.arrayBuffer();
          return new Response(bytes, {
            headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=31536000, immutable" },
          });
        }
      } catch {
        return new Response("Not found", { status: 404 });
      }
    }

    if (req.method === "GET" && restPath === "/api/translate") {
      const text = (url.searchParams.get("text") || "").slice(0, 4000);
      const langCodeRe = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;
      const targetRaw = url.searchParams.get("target") || "en";
      const target = langCodeRe.test(targetRaw) ? targetRaw : "en";
      const altRaw = url.searchParams.get("alt") || "";
      const alt = langCodeRe.test(altRaw) ? altRaw : "";
      if (!text.trim()) return json({ translated: "" });
      const { translated, via, eff } = await resolveTranslation(text, target, alt);
      console.log("[translate] via=" + via + " eff=" + eff + " ok=" + !!translated);
      return json({ translated });
    }

    // Many strings in one request (the room page batches what a screen needs).
    // Same logic as /api/translate per string, a few at a time.
    if (req.method === "POST" && restPath === "/api/translate-batch") {
      const body = await readJson(req);
      const langCodeRe = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;
      const targetRaw = typeof body?.target === "string" ? body.target : "en";
      const target = langCodeRe.test(targetRaw) ? targetRaw : "en";
      const altRaw = typeof body?.alt === "string" ? body.alt : "";
      const alt = langCodeRe.test(altRaw) ? altRaw : "";
      const texts: string[] = Array.isArray(body?.texts) ? body.texts.slice(0, 50).map((x: unknown) => (typeof x === "string" ? x.slice(0, 4000) : "")) : [];
      // App wording (buttons, labels): Claude with a glossary, kept for good.
      if (body?.ui === true && target !== "en" && !alt.startsWith("gib") && target !== "gib" && target !== "tlh") {
        const tr = await uiTranslateBatch(texts, target);
        console.log("[translate-batch] ui target=" + target + " n=" + texts.length + " ok=" + tr.filter(Boolean).length);
        return json({ translated: tr });
      }
      const out: string[] = new Array(texts.length).fill("");
      let next = 0, ok = 0;
      const worker = async () => {
        while (next < texts.length) {
          const i = next++;
          if (!texts[i].trim()) continue;
          try { out[i] = (await resolveTranslation(texts[i], target, alt)).translated || ""; } catch { out[i] = ""; }
          if (out[i]) ok++;
        }
      };
      await Promise.all(Array.from({ length: Math.min(8, texts.length) }, worker));
      console.log("[translate-batch] target=" + target + " n=" + texts.length + " ok=" + ok);
      return json({ translated: out });
    }

    if (req.method === "GET" && restPath === "/api/geocode") {
      const lat = url.searchParams.get("lat");
      const lon = url.searchParams.get("lon");
      if (!lat || !lon) return json({ place: "" });
      try {
        const gUrl =
          "https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=" +
          encodeURIComponent(lat) +
          "&lon=" +
          encodeURIComponent(lon) +
          "&zoom=14&addressdetails=1";
        const res = await fetch(gUrl, { headers: { "User-Agent": "NearuneApp/1.0 (personal use)" } });
        if (!res.ok) return json({ place: "" });
        const data: any = await res.json();
        const addr = data.address || {};
        const place = addr.city || addr.town || addr.village || addr.suburb || addr.county || "";
        const region = addr.state || addr.country || "";
        const label = place && region ? place + ", " + region : place || "";
        return json({ place: label });
      } catch {
        return json({ place: "" });
      }
    }

    if (req.method === "POST" && url.pathname === "/api/icon-upload") {
      const body = await readJson(req);
      const key = body && body.key;
      const dataUrl = body && body.dataUrl;
      if ((key !== "favicon" && key !== "touch") || typeof dataUrl !== "string") return json({ error: "invalid" }, { status: 400 });
      const match = dataUrl.match(/^data:image\/png;base64,(.+)$/);
      if (!match) return json({ error: "invalid" }, { status: 400 });
      let bytes: Uint8Array;
      try {
        bytes = Buffer.from(match[1], "base64");
      } catch {
        return json({ error: "invalid" }, { status: 400 });
      }
      if (bytes.length > 2 * 1024 * 1024) return json({ error: "too_large" }, { status: 400 });
      if (useS3 && s3) {
        await s3.file("brand/" + key + ".png").write(bytes, { type: "image/png" });
      } else {
        await Bun.write("./local-icon-" + key + ".png", bytes);
      }
      return json({ ok: true });
    }

    // Universal links: tells iOS that invite links (/j/...) and confirmation
    // links belong to the Nearune app. Must be served as plain JSON at exactly
    // this path, with no redirect. The Team ID comes from existing Apple vars.
    if (req.method === "GET" && url.pathname === "/.well-known/apple-app-site-association") {
      const teamId = Bun.env.APPLE_TEAM_ID || Bun.env.APNS_TEAM_ID || Bun.env.APPLE_WEATHERKIT_TEAM_ID || "";
      if (!teamId) return new Response("Not found", { status: 404 });
      const body = {
        applinks: {
          details: [
            { appIDs: [teamId + ".com.nearune.app"], components: [{ "/": "/j/*" }, { "/": "/a/*" }, { "/": "/g/*" }, { "/": "/r/*/api/confirm" }] },
            // Vicini (the group app, src/circle.ts): group invite links and group pages open in it.
            { appIDs: [teamId + ".ai.nearune.vicini"], components: [{ "/": "/c/*" }] },
          ],
        },
      };
      return new Response(JSON.stringify(body), { headers: { "content-type": "application/json", "cache-control": "public, max-age=300" } });
    }

    // Android app links: tells Android that invite links (/j/...) open the
    // Nearune app. The SHA-256 fingerprint(s) of the app's signing key come
    // from ANDROID_SHA256_FINGERPRINTS (comma-separated, from Play Console →
    // App integrity → App signing, plus the upload key if testing locally).
    if (req.method === "GET" && url.pathname === "/.well-known/assetlinks.json") {
      const list = (v: string | undefined) => (v || "").split(",").map((x) => x.trim()).filter(Boolean);
      const fps = list(Bun.env.ANDROID_SHA256_FINGERPRINTS);
      // Vicini's Android app (ai.nearune.vicini): its own signing key from
      // Play Console, in VICINI_ANDROID_SHA256_FINGERPRINTS.
      const circleFps = list(Bun.env.VICINI_ANDROID_SHA256_FINGERPRINTS);
      if (!fps.length && !circleFps.length) return new Response("Not found", { status: 404 });
      const body: any[] = [];
      if (fps.length) body.push({ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: "com.nearune.app", sha256_cert_fingerprints: fps } });
      if (circleFps.length) body.push({ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: "ai.nearune.vicini", sha256_cert_fingerprints: circleFps } });
      return new Response(JSON.stringify(body), { headers: { "content-type": "application/json", "cache-control": "public, max-age=300" } });
    }

    // The Never Have I Ever how-to clip. iOS needs Range support to play video.
    if (req.method === "GET" && url.pathname === "/nhie-howto.mp4") {
      const f = Bun.file(import.meta.dir + "/nhie-howto.mp4");
      if (!(await f.exists())) return new Response("Not found", { status: 404 });
      const size = f.size;
      const base = { "content-type": "video/mp4", "accept-ranges": "bytes", "cache-control": "public, max-age=86400" };
      const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") || "");
      if (m && (m[1] || m[2])) {
        let start = m[1] ? parseInt(m[1], 10) : Math.max(0, size - parseInt(m[2], 10));
        let end = m[1] && m[2] ? parseInt(m[2], 10) : size - 1;
        if (end >= size) end = size - 1;
        if (start > end || start >= size) return new Response(null, { status: 416, headers: { "content-range": "bytes */" + size } });
        return new Response(f.slice(start, end + 1), { status: 206, headers: { ...base, "content-range": "bytes " + start + "-" + end + "/" + size, "content-length": String(end - start + 1) } });
      }
      return new Response(f, { headers: { ...base, "content-length": String(size) } });
    }

    if (req.method === "GET" && url.pathname === "/google-play-badge.svg") {
      return new Response(GOOGLE_PLAY_BADGE_SVG, {
        headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=86400" },
      });
    }

    if (req.method === "GET" && url.pathname === "/google-play-badge.png") {
      return new Response(Buffer.from(GOOGLE_PLAY_BADGE_PNG_B64, "base64"), {
        headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" },
      });
    }

    if (req.method === "GET" && url.pathname === "/app-store-badge.png") {
      return new Response(Buffer.from(APP_STORE_BADGE_B64, "base64"), {
        headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" },
      });
    }

    if (req.method === "GET" && (url.pathname === "/favicon.png" || url.pathname === "/favicon.ico" || url.pathname === "/apple-touch-icon.png")) {
      const key = url.pathname === "/apple-touch-icon.png" ? "touch" : "favicon";
      try {
        if (useS3 && s3) {
          const file = s3.file("brand/" + key + ".png");
          if (!(await file.exists())) return new Response("Not found", { status: 404 });
          return new Response(await file.arrayBuffer(), { headers: { "content-type": "image/png", "cache-control": "public, max-age=3600" } });
        }
        const f = Bun.file("./local-icon-" + key + ".png");
        if (!(await f.exists())) return new Response("Not found", { status: 404 });
        return new Response(await f.arrayBuffer(), { headers: { "content-type": "image/png", "cache-control": "public, max-age=3600" } });
      } catch {
        return new Response("Not found", { status: 404 });
      }
    }

    if (req.method === "GET" && restPath === "/healthz") {
      return new Response("ok");
    }

    // Unknown page (Mark, Dec 4): Google Play rejected Android 1.0.6 for
    // "doesn't open or load". Its reviewer opened the app's invite-link
    // prefix nearune.ai/j/ with no code and got a bare "Not found". Any page
    // address we don't know now goes to the start screen instead. API calls
    // and files (anything with an extension) still get a 404.
    if ((req.method === "GET" || req.method === "HEAD") && !/\/api\//.test(url.pathname) && !/\.[A-Za-z0-9]{1,8}$/.test(url.pathname)) {
      console.log("[not-found-home] " + url.pathname.slice(0, 120));
      return new Response(null, { status: 302, headers: { location: "/" } });
    }
    return new Response("Not found", { status: 404 });
}

console.log("Nearune listening on " + PORT + " (storage: " + (useS3 ? "s3" : "local file") + ")");
ensurePuzzleMigrated("").catch((err) => console.error("[puzzle-migrate] failed", err));

// Rooms where someone tapped "create" but nobody ever registered pile up in
// the admin list. Once a day, remove ones that are over 7 days old with no
// people, no answers and no puzzle. Rooms with any registered person, and the
// original room, are never touched.
// ---- Invite links: 5 days, with reminders on days 1, 2 and the last day --
// A partner invite link works for 5 days from when it was made. While it's
// waiting, the person who sent it (if they have notifications on) gets up to
// three reminders: after 1 day, 2 days, and on the last day before it
// expires. Then the link is deleted; the next time the inviter opens their
// room the app makes them a fresh link. Reminders only go out between 9 AM
// and 9 PM the inviter's time. Not for Make a friend rooms (those close on
// their own after 24 hours). Checked every 10 minutes. There's also one
// reminder 1 hour after the invite was sent if they still haven't joined.
const INVITE_TTL_MS = 5 * 24 * 60 * 60 * 1000; // 5 days (Mark, Dec 10; was 3)
const HOUR_NUDGE_MS = 60 * 60 * 1000;
// A link a friend already joined with (Mark, Dec 10: it keeps working forever and
// takes that person back into the room). Only while that person is still in it.
function usedInviteWho(st: any, token: string): PersonKey | null {
  const u = st && st.usedInvites && st.usedInvites[token];
  if (!u || (u.who !== "mark" && u.who !== "nikita")) return null;
  return st.people && st.people[u.who] && st.people[u.who].confirmed ? u.who : null;
}
function inviteLive(inv: { at: string }): boolean {
  const t = Date.parse(inv.at);
  return !isFinite(t) || Date.now() - t < INVITE_TTL_MS;
}
// Two sets of reminders. If the app saw the invite go out (link shared or
// copied, or emailed), they're written to someone who DID send it and is
// waiting on the person they invited. If it never went out, they're about
// sending it for the first time. The last one says how many hours are left.
type InviteNudge = { title: (h: number, w: string) => string; body: (h: number, w: string) => string };
// Reminders name the person, not the app: "your partner", "your friend".
// w is that phrase; cap() starts a sentence with it.
function invitedLabel(rel: string | undefined): string {
  return rel === "significant_other" ? "your partner" : rel === "family" ? "your family member" : rel === "friend" ? "your friend" : "the person you invited";
}
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
// Day 1, day 2, then 12 hours before the link expires.
const INVITE_NUDGE_AFTER = [24 * 60 * 60 * 1000, 48 * 60 * 60 * 1000, INVITE_TTL_MS - 12 * 60 * 60 * 1000];
const hrs = (h: number) => h + (h === 1 ? " hour" : " hours");
const INVITE_NUDGES_SENT: InviteNudge[] = [
  { title: (_h, w) => cap(w) + " hasn't seen today's question yet", body: () => "A quick note from you can help. Tap to send your link again, so you can start answering together." },
  { title: (_h, w) => "Still waiting on " + w, body: () => "It's been 2 days. Send them a little note with your link. One question a day keeps you close." },
  { title: (h) => "Your invite expires in " + hrs(h), body: (_h, w) => cap(w) + " hasn't joined yet. Send one last note so you don't miss starting together." },
];
const INVITE_NUDGES_UNSENT: InviteNudge[] = [
  { title: () => "Who do you wish you talked to more?", body: () => "Your room is ready. Send it to them, and today's question opens for you both." },
  { title: (_h, w) => w === "the person you invited" ? "Today's question is waiting for someone you miss" : "Today's question is waiting for " + w, body: () => "Send your link with one tap, so you can start answering together." },
  { title: (h) => "Your invite link expires in " + hrs(h), body: () => "Send it to someone you'd like to be closer to. After that, open Nearune for a fresh link." },
];
// Did the invite really go out? "invite_shared" is recorded on the Send tap,
// before the share screen opens, so someone who closed the share screen
// without sending also has it (Mark, Dec 2). Returns when it went out, or 0.
function inviteSentAt(f: any, inv: any): number {
  f = f || {};
  if (inv && (inv.instagram || !inv.link)) return Date.parse(String(inv.at || "")) || Date.now();
  const done = [f.invite_share_done, f.invite_copied, f.invite_emailed].map((x) => Date.parse(String(x || ""))).filter((x) => isFinite(x));
  if (done.length) return Math.min(...done);
  if (f.invite_shared && !f.invite_share_cancel) return Date.parse(String(f.invite_shared)) || 0;
  return 0;
}
function localHour(tz: string | undefined): number {
  try { return Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: tz || "America/Los_Angeles" }).format(new Date())); } catch { return 12; }
}
// Morning reminder (Dec 6): at 9 AM each person's own time (any time until
// 9 PM if the server was down at 9), one push per person per room-day when
// they haven't answered today's question yet. Names the other person, opens
// that room, and has a per-room tag so several rooms don't collapse into
// one alert. Stops after 5 reminders in a row with no answer from them,
// and starts again once they answer.
const MORNING_IN_SERVER = true;
const MORNING_MAX_UNANSWERED = 5;
// One morning reminder per phone, even when someone is in several rooms
// (kept in memory; a restart at worst allows one extra).
const morningByPhone = new Map<string, number>();
async function morningReminderSweep(): Promise<void> {
  if (!MORNING_IN_SERVER || !anyPushConfigured) return;
  try {
    for (const id of await listRoomIds()) {
      let st: any;
      try { st = await loadState(id); } catch { continue; }
      if (!st || st.closed || st.friendWaiting || !st.pushSubs) continue;
      const ppl: any = st.people || {};
      if (!(ppl.mark && ppl.mark.confirmed && ppl.nikita && ppl.nikita.confirmed)) continue;
      const today = todayKeyFor(st);
      const a = (st.answers && st.answers[today]) || {};
      for (const who of ["mark", "nikita"] as PersonKey[]) {
        const sub = st.pushSubs[who];
        if (!sub) continue;
        const mr = (st.morningRemind && st.morningRemind[who]) || {};
        if (mr.day === today) continue;
        if (a[who] && a[who].text) continue;
        const h = localHour(effectiveTz(ppl[who], today));
        if (h < 9 || h >= 21) continue;
        // Count reminders since this person's last answer in this room.
        const days = Object.keys(st.answers || {}).filter((d) => st.answers[d] && st.answers[d][who] && st.answers[d][who].text).sort();
        const lastAns = days.length ? days[days.length - 1] : "";
        const streak = mr.since === lastAns ? (mr.count || 0) : 0;
        if (streak >= MORNING_MAX_UNANSWERED) continue;
        const phone = String((sub as any).token || (sub as any).endpoint || "");
        const lastPhone = morningByPhone.get(phone) || 0;
        if (phone && Date.now() - lastPhone < 20 * 60 * 60 * 1000) continue;
        if (phone) morningByPhone.set(phone, Date.now());
        const other: PersonKey = who === "mark" ? "nikita" : "mark";
        const otherName = String(ppl[other].name || "").trim().split(/\s+/)[0] || "Your partner";
        const otherAnswered = !!(a[other] && a[other].text);
        const neverAnswered = !lastAns;
        const title = otherAnswered
          ? otherName + " answered today's question"
          : st.origin === "friend" && neverAnswered
          ? otherName + " is waiting to hear from you"
          : "Today's question with " + otherName + " is up";
        const body = otherAnswered ? "Answer yours to see what they said." : "It takes a minute. Tap to answer.";
        const res = await sendPush(sub, { title, body, badge: unansweredCount(st, today), tag: "morning-" + id, url: "/r/" + id + "/" } as any);
        await saveState(id, (s: any) => {
          if (res.gone) { if (s.pushSubs) delete s.pushSubs[who]; return; }
          if (!s.morningRemind) s.morningRemind = {};
          s.morningRemind[who] = { day: today, since: lastAns, count: streak + 1 };
        });
        console.log("[morning] room=" + id + " who=" + who + " " + (res.ok ? "sent" : res.gone ? "gone" : "failed") + " n=" + (streak + 1));
      }
    }
  } catch (err) {
    console.error("[morning] failed", err);
  }
}
setTimeout(morningReminderSweep, 5 * 60 * 1000);
setInterval(morningReminderSweep, 15 * 60 * 1000);

async function inviteSweep(): Promise<void> {
  try {
    const now = Date.now();
    for (const id of await listRoomIds()) {
      let st: any;
      try { st = await loadState(id); } catch { continue; }
      if (st.origin === "friend" || st.closed || !st.pendingInvite) continue;
      for (const other of ["mark", "nikita"] as PersonKey[]) {
        const inv = st.pendingInvite[other];
        if (!inv || !inv.token) continue;
        if (st.people && st.people[other] && st.people[other].confirmed) continue;
        const age = now - Date.parse(inv.at);
        if (!isFinite(age)) continue;
        if (age >= INVITE_TTL_MS) {
          await saveState(id, (s) => {
            const cur = s.pendingInvite && s.pendingInvite[other];
            if (cur && cur.token === inv.token) {
              delete s.pendingInvite![other];
              const ex = Object.assign({}, s.expiredInvites || {});
              ex[inv.token] = { who: other, at: new Date().toISOString() };
              const keep = Object.keys(ex).sort((x, y) => Date.parse(ex[y].at) - Date.parse(ex[x].at)).slice(0, 5);
              s.expiredInvites = Object.fromEntries(keep.map((k) => [k, ex[k]]));
            }
          });
          console.log("[invite-expired] room=" + (id || "main") + " link made " + inv.at);
          continue;
        }
        const inviterKey: PersonKey = other === "mark" ? "nikita" : "mark";
        const sub = st.pushSubs && st.pushSubs[inviterKey];
        if (!sub) continue;
        // One hour after the invite went out with no join yet: one quick
        // reminder to the inviter, before the later ones.
        {
          const f0 = st.funnel || {};
          const sentAt = inviteSentAt(f0, inv);
          const sinceSent = now - sentAt;
          if (sentAt > 0 && sinceSent >= HOUR_NUDGE_MS && age < INVITE_NUDGE_AFTER[0] && st.inviteHourNudgeToken !== inv.token && !(st.inviteNudgeToken === inv.token && st.inviteNudgeCount)) {
            const inv0 = st.people && st.people[inviterKey];
            const h0 = localHour(inv0 && inv0.tz);
            if (h0 >= 9 && h0 < 21) {
              const w0 = invitedLabel(st.relationship);
              const r0 = await sendPush(sub, { title: cap(w0) + " hasn't joined yet", body: "Today's question is waiting for you both. A quick note from you can help. Tap to send your link again.", tag: "invite-nudge", url: (id ? "/r/" + id : "") + "/?resend=1&n=0" } as any);
              if (r0.ok) {
                console.log("[invite-nudge] room=" + (id || "main") + " 1h");
                await saveState(id, (s) => { s.inviteHourNudgeToken = inv.token; });
              }
              if (r0.gone) await saveState(id, (s) => { if (s.pushSubs) delete s.pushSubs[inviterKey]; });
              continue;
            }
          }
        }
        // One hour after sign-up made the link, if it still hasn't gone out:
        // one gentle reminder (the next unsent one comes at 24 hours).
        {
          const f1 = st.funnel || {};
          const sent1 = inviteSentAt(f1, inv) > 0;
          // A reminder they asked for ("Remind me tonight"): send it when due,
          // and skip the automatic one-hour reminder while it's pending.
          const rm = (st as any).inviteRemindMe;
          if (!sent1 && rm && rm.who === inviterKey) {
            if (Date.now() >= Date.parse(rm.at)) {
              const wR = invitedLabel(st.relationship);
              const rR = await sendPush(sub, { title: "Here's your reminder", body: (wR === "the person you invited" ? "Your invite is ready. Send it with one tap" : "Your invite is ready. Send it to " + wR + " with one tap") + ", and today's question opens for you both.", tag: "invite-nudge", url: id ? "/r/" + id : "/" } as any);
              console.log("[invite-remind-me] room=" + (id || "main") + " sent ok=" + rR.ok);
              await saveState(id, (s) => { delete (s as any).inviteRemindMe; if (rR.gone && s.pushSubs) delete s.pushSubs[inviterKey]; });
            }
            continue;
          }
          if (!sent1 && age >= HOUR_NUDGE_MS && age < INVITE_NUDGE_AFTER[0] && st.inviteHourNudgeToken !== inv.token && !(st.inviteNudgeToken === inv.token && st.inviteNudgeCount)) {
            const inv1 = st.people && st.people[inviterKey];
            const h1 = localHour(inv1 && inv1.tz);
            if (h1 >= 9 && h1 < 21) {
              const w1 = invitedLabel(st.relationship);
              const r1 = await sendPush(sub, { title: "Your invite hasn't gone out yet", body: (w1 === "the person you invited" ? "Send it with one tap" : "Send it to " + w1 + " with one tap") + ", and today's question opens for you both.", tag: "invite-nudge", url: id ? "/r/" + id : "/" } as any);
              if (r1.ok) {
                console.log("[invite-nudge] room=" + (id || "main") + " 1h unsent");
                await saveState(id, (s) => { s.inviteHourNudgeToken = inv.token; });
              }
              if (r1.gone) await saveState(id, (s) => { if (s.pushSubs) delete s.pushSubs[inviterKey]; });
              continue;
            }
          }
        }
        const count = st.inviteNudgeToken === inv.token ? (st.inviteNudgeCount || 0) : 0;
        if (count >= INVITE_NUDGE_AFTER.length || age < INVITE_NUDGE_AFTER[count]) continue;
        const inviter = st.people && st.people[inviterKey];
        const h = localHour(inviter && inviter.tz);
        if (h < 9 || h >= 21) continue;
        const hoursLeft = Math.max(1, Math.ceil((INVITE_TTL_MS - age) / (60 * 60 * 1000)));
        const f = st.funnel || {};
        const wasSent = inviteSentAt(f, inv) > 0;
        const nudge = (wasSent ? INVITE_NUDGES_SENT : INVITE_NUDGES_UNSENT)[count];
        const wN = invitedLabel(st.relationship);
        // n tells the follow-up card which message to offer (day 1, day 2 or last day).
        const res = await sendPush(sub, { title: nudge.title(hoursLeft, wN), body: nudge.body(hoursLeft, wN), tag: "invite-nudge", url: (id ? "/r/" + id : "") + "/?resend=1&n=" + (count + 1) } as any);
        if (res.ok) {
          console.log("[invite-nudge] room=" + (id || "main") + " #" + (count + 1));
          await saveState(id, (s) => { s.inviteNudgeAt = new Date().toISOString(); s.inviteNudgeCount = count + 1; s.inviteNudgeToken = inv.token; });
        }
        if (res.gone) await saveState(id, (s) => { if (s.pushSubs) delete s.pushSubs[inviterKey]; });
      }
    }
  } catch (err) {
    console.error("[invite-sweep] failed", err);
  }
}
// One-time follow-up (Mark, Nov 26): rooms created before the tracking fix
// where the invite went out but the other person never joined. One push at
// 10 AM the inviter's time, opening the "Send a follow-up" card with a fresh
// link. REENGAGE_SEND false = dry run: only logs who would get it.
const REENGAGE_SEND = true;
const REENGAGE_BEFORE = Date.parse("2026-11-27T03:56:00Z");
let reengageDryLogged = false;
async function reengageSweep(): Promise<void> {
  try {
    const eligible: string[] = [], noPush: string[] = [];
    for (const id of await listRoomIds()) {
      let st: any;
      try { st = await loadState(id); } catch { continue; }
      if (!st || !st.createdAt || Date.parse(st.createdAt) >= REENGAGE_BEFORE) continue;
      if (st.origin === "friend" || st.closed || st.reengageAt) continue;
      const ppl: any = st.people || {};
      const inviterKey = (["mark", "nikita"] as PersonKey[]).find((k) => ppl[k] && ppl[k].confirmed);
      if (!inviterKey) continue;
      const other: PersonKey = inviterKey === "mark" ? "nikita" : "mark";
      if (ppl[other] && ppl[other].confirmed) continue;
      const f = st.funnel || {};
      const pi = st.pendingInvite && st.pendingInvite[other];
      const sent = !!(f.invite_shared || f.invite_emailed || f.invite_share_done || f.invite_copied || (pi && (pi.instagram || !pi.link)));
      if (!sent) continue;
      const sub = st.pushSubs && st.pushSubs[inviterKey];
      if (!sub) { noPush.push(id); continue; }
      eligible.push(id);
      if (!REENGAGE_SEND) continue;
      if (st.inviteNudgeAt && Date.now() - Date.parse(st.inviteNudgeAt) < 20 * 60 * 60 * 1000) continue;
      if (localHour(ppl[inviterKey].tz) !== 10) continue;
      const w = invitedLabel(st.relationship);
      const res = await sendPush(sub, { title: w === "the person you invited" ? "Still hoping they'll join?" : "Still hoping " + w + " will join?", body: "Your first invite may have gotten lost. Tap to send a fresh link with a quick note.", tag: "invite-nudge", url: (id ? "/r/" + id : "") + "/?resend=1&n=2" } as any);
      if (res.ok) {
        console.log("[reengage] sent room=" + (id || "main"));
        await saveState(id, (s: any) => { s.reengageAt = new Date().toISOString(); });
      }
      if (res.gone) await saveState(id, (s) => { if (s.pushSubs) delete s.pushSubs[inviterKey]; });
    }
    if (!REENGAGE_SEND && !reengageDryLogged) {
      reengageDryLogged = true;
      console.log("[reengage-dry] would notify " + eligible.length + " rooms: " + eligible.join(",") + " | sent but notifications off: " + noPush.length + " (" + noPush.join(",") + ")");
    }
  } catch (err) {
    console.error("[reengage] failed", err);
  }
}
setTimeout(reengageSweep, 3 * 60 * 1000);
setInterval(reengageSweep, 10 * 60 * 1000);
setTimeout(inviteSweep, 4 * 60 * 1000);
// Every 10 minutes, so the 1-hour reminder goes out close to the hour.
setInterval(inviteSweep, 10 * 60 * 1000);

// One-time "your invite just got easier" push (Mark, Dec 8), to everyone whose
// invite is still waiting, after invites switched to store links that open the
// room. Off unless the Railway variable INVITE_EASIER is set:
//   INVITE_EASIER=dry  -> only logs who would get it ("[invite-easier] dry ...")
//   INVITE_EASIER=send -> sends it, once per room, 9 AM-9 PM in the inviter's
//                         own time (later runs pick up anyone outside that window)
// It stops by itself after Dec 11, 2026.
const INVITE_EASIER_UNTIL = Date.parse("2026-12-12T08:00:00Z");
const INVITE_EASIER_BEFORE = Date.parse("2026-12-08T20:00:00Z");
async function inviteEasierSweep(): Promise<void> {
  const mode = (Bun.env.INVITE_EASIER || "").trim().toLowerCase();
  if ((mode !== "dry" && mode !== "send") || Date.now() > INVITE_EASIER_UNTIL) return;
  try {
    let eligible = 0, nowOk = 0, sent = 0, gone = 0, failed = 0;
    const lines: string[] = [];
    for (const id of await listRoomIds()) {
      let st: any;
      try { st = await loadState(id); } catch { continue; }
      if (!id || st.origin === "friend" || st.closed || !st.pendingInvite || st.inviteEasierSent) continue;
      for (const other of ["mark", "nikita"] as PersonKey[]) {
        const inv = st.pendingInvite[other];
        if (!inv || !inv.token || !inviteLive(inv)) continue;
        // Only invites made BEFORE the store links went live (Dec 8, ~12:00 PM PT).
        // Newer invites already carry the store links, so "your invite just got
        // easier" would make no sense to them (it reached two on Dec 8 before this).
        if (!(Date.parse(inv.at) < INVITE_EASIER_BEFORE)) continue;
        if (st.people && st.people[other] && st.people[other].confirmed) continue;
        const inviterKey: PersonKey = other === "mark" ? "nikita" : "mark";
        const inviter = st.people && st.people[inviterKey];
        const sub = st.pushSubs && st.pushSubs[inviterKey];
        if (!inviter || !inviter.confirmed || !sub) continue;
        eligible++;
        const hr = localHour(inviter.tz);
        const inWindow = hr >= 9 && hr < 21;
        if (inWindow) nowOk++;
        // In the inviter's own app language (Mark, Dec 8). sendPush translates
        // title and body into payload.lang (cached after the first one).
        let pLang = inviter.language ? langCodeForName(String(inviter.language)) : null;
        if (pLang === "pt" && /Portugal$/i.test(String(inviter.location || ""))) pLang = "pt-PT";
        if (pLang && /^(gib|tlh)$/.test(pLang)) pLang = null;
        const w = invitedLabel(st.relationship);
        const eTitle = "Your invite just got easier to accept";
        const eBody = cap(w) + " can now get Nearune straight from your link, and it opens right into your room. Tap to send it again.";
        let preview = "";
        if (mode === "dry" && pLang && pLang !== "en") {
          const tr = await Promise.race([uiTranslateBatch([eTitle, eBody], pLang).catch(() => [] as string[]), new Promise<string[]>((r) => setTimeout(() => r([]), 15000))]);
          preview = tr[0] ? " \u2192 " + tr[0] + " / " + (tr[1] || "") : " (translation not ready)";
        }
        lines.push(id + " (" + String(inviter.name || "?").split(" ")[0] + ", " + (inviter.tz || "?") + " " + hr + "h" + (inWindow ? "" : ", later") + ", " + (pLang || "en") + preview + ")");
        if (mode !== "send" || !inWindow) continue;
        const res = await sendPush(sub, {
          title: eTitle,
          body: eBody,
          tag: "invite-easier",
          url: "/r/" + id + "/?resend=1&n=0",
          ...(pLang && pLang !== "en" ? { lang: pLang } : {}),
        } as any);
        // A failed send (not "app removed") is tried again on the next run.
        if (res.ok || res.gone) await saveState(id, (s: any) => {
          s.inviteEasierSent = new Date().toISOString();
          if (res.gone && s.pushSubs) delete s.pushSubs[inviterKey];
        });
        if (res.ok) sent++; else if (res.gone) gone++; else failed++;
        console.log("[invite-easier] room=" + id + " " + (res.ok ? "sent" : res.gone ? "gone (app removed)" : "failed"));
      }
    }
    console.log("[invite-easier] " + mode + ": " + eligible + " waiting invites with notifications on, " + nowOk + " in their 9 AM-9 PM window now" + (mode === "send" ? "; sent " + sent + ", gone " + gone + ", failed " + failed : "") + ". " + lines.slice(0, 60).join(" | "));
  } catch (err) {
    console.error("[invite-easier] failed", err);
  }
}
setTimeout(inviteEasierSweep, 2 * 60 * 1000);
setInterval(inviteEasierSweep, 15 * 60 * 1000);

// One-time "sorry, that was our fault" push (Mark, Dec 10) to inviters whose
// friend reached the App Store or Google Play from the invite but never made it
// into the room (an install the app couldn't match to the invite, before the
// Dec 9 evening fixes). The rooms are named one by one in a Railway variable,
// so nobody else can get it:
//   INVITE_STUCK_ROOMS=mellowtide80,sunnycloud13
//   INVITE_STUCK=dry  -> only logs who would get it ("[invite-stuck] dry ...")
//   INVITE_STUCK=send -> sends it, once per room, 9 AM-9 PM in the inviter's own
//                        time, and only while the friend still hasn't joined
// It stops by itself after Dec 12, 2026.
const INVITE_STUCK_UNTIL = Date.parse("2026-12-13T08:00:00Z");
async function inviteStuckSweep(): Promise<void> {
  const mode = (Bun.env.INVITE_STUCK || "").trim().toLowerCase();
  if ((mode !== "dry" && mode !== "send") || Date.now() > INVITE_STUCK_UNTIL) return;
  const ids = String(Bun.env.INVITE_STUCK_ROOMS || "").split(",").map((x) => x.trim().toLowerCase()).filter((x) => /^[a-z0-9]{1,40}$/.test(x));
  try {
    let sent = 0, gone = 0, failed = 0;
    const lines: string[] = [];
    for (const id of ids) {
      let st: any;
      try { if (!(await roomExists(id))) { lines.push(id + " (no such room)"); continue; } st = await loadState(id); } catch { continue; }
      if (st.inviteStuckSent) { lines.push(id + " (already sent)"); continue; }
      if (st.closed || st.origin === "friend") { lines.push(id + " (closed or Make a friend)"); continue; }
      // Who's waiting comes from who signed up, not from the pending invite (Dec 12):
      // that record is deleted when the 5-day link expires, and those rooms were
      // skipped without a log line though the friend never got in. Tapping the push
      // makes a fresh link if the old one expired.
      const ppl0: any = st.people || {};
      const inviter0 = (["mark", "nikita"] as PersonKey[]).find((k) => ppl0[k] && ppl0[k].confirmed);
      if (!inviter0) { lines.push(id + " (nobody signed up)"); continue; }
      // No second apology the same day: the Dec 11 sorry alert may have just reached them.
      if (st.inviteSorryPushAt && Date.now() - Date.parse(st.inviteSorryPushAt) < 20 * 60 * 60 * 1000) { lines.push(id + " (sorry alert pushed under 20h ago, later)"); continue; }
      for (const other of [inviter0 === "mark" ? "nikita" : "mark"] as PersonKey[]) {
        if (st.people && st.people[other] && st.people[other].confirmed) { lines.push(id + " (friend joined, skipped)"); continue; }
        const inviterKey: PersonKey = other === "mark" ? "nikita" : "mark";
        const inviter = st.people && st.people[inviterKey];
        const sub = st.pushSubs && st.pushSubs[inviterKey];
        if (!inviter || !inviter.confirmed) continue;
        if (!sub) { lines.push(id + " (" + String(inviter.name || "?").split(" ")[0] + ": notifications off, can't reach)"); continue; }
        const hr = localHour(inviter.tz);
        const inWindow = hr >= 9 && hr < 21;
        let pLang = inviter.language ? langCodeForName(String(inviter.language)) : null;
        if (pLang === "pt" && /Portugal$/i.test(String(inviter.location || ""))) pLang = "pt-PT";
        if (pLang && /^(gib|tlh)$/.test(pLang)) pLang = null;
        const w = invitedLabel(st.relationship);
        const sTitle = "We're sorry, that was our mistake";
        const sBody = "If " + w + " installed Nearune from your link and didn't land in your room, that was our fault, not yours. We've learned from it and fixed it. Tap to send your link again, and now it opens right into your room.";
        let preview = "";
        if (mode === "dry" && pLang && pLang !== "en") {
          const tr = await Promise.race([uiTranslateBatch([sTitle, sBody], pLang).catch(() => [] as string[]), new Promise<string[]>((r) => setTimeout(() => r([]), 15000))]);
          preview = tr[0] ? " \u2192 " + tr[0] + " / " + (tr[1] || "") : " (translation not ready)";
        }
        lines.push(id + " (" + String(inviter.name || "?").split(" ")[0] + ", " + (inviter.tz || "?") + " " + hr + "h" + (inWindow ? "" : ", later") + ", " + (pLang || "en") + preview + ")");
        if (mode !== "send" || !inWindow) continue;
        const res = await sendPush(sub, {
          title: sTitle,
          body: sBody,
          tag: "invite-stuck",
          url: "/r/" + id + "/?resend=1&n=0",
          ...(pLang && pLang !== "en" ? { lang: pLang } : {}),
        } as any);
        if (res.ok || res.gone) await saveState(id, (s2: any) => {
          s2.inviteStuckSent = new Date().toISOString();
          if (res.gone && s2.pushSubs) delete s2.pushSubs[inviterKey];
        });
        if (res.ok) sent++; else if (res.gone) gone++; else failed++;
        console.log("[invite-stuck] room=" + id + " " + (res.ok ? "sent" : res.gone ? "gone (app removed)" : "failed"));
      }
    }
    console.log("[invite-stuck] " + mode + ": " + lines.join(" | ") + (mode === "send" ? "; sent " + sent + ", gone " + gone + ", failed " + failed : ""));
  } catch (err) {
    console.error("[invite-stuck] failed", err);
  }
}
setTimeout(inviteStuckSweep, 90 * 1000);
setInterval(inviteStuckSweep, 15 * 60 * 1000);

// One-time thank-you push (Mark, Dec 13) to an inviter who has waited a long
// time on a stuck invite, with a one-line status report and the exact time
// (in their own clock) their link stays open. Rooms are named one by one:
//   INVITE_THANKS_ROOMS=mellowtide80
//   INVITE_THANKS=dry  -> logs who would get it and the exact text
//   INVITE_THANKS=send -> sends once per room, 9 AM-9 PM their time, only while
//                         the link is still open and the person hasn't joined
const INVITE_THANKS_UNTIL = Date.parse("2026-12-16T08:00:00Z");
async function inviteThanksSweep(): Promise<void> {
  const mode = (Bun.env.INVITE_THANKS || "").trim().toLowerCase();
  if ((mode !== "dry" && mode !== "send") || Date.now() > INVITE_THANKS_UNTIL) return;
  const ids = String(Bun.env.INVITE_THANKS_ROOMS || "").split(",").map((x) => x.trim().toLowerCase()).filter((x) => /^[a-z0-9]{1,40}$/.test(x));
  const lines: string[] = [];
  let sent = 0, failed = 0;
  try {
    for (const id of ids) {
      let st: any;
      try { if (!(await roomExists(id))) { lines.push(id + " (no such room)"); continue; } st = await loadState(id); } catch { continue; }
      if (st.inviteThanksSent) { lines.push(id + " (already sent)"); continue; }
      for (const other of ["mark", "nikita"] as PersonKey[]) {
        const inv = st.pendingInvite && st.pendingInvite[other];
        if (!inv || !inv.token) continue;
        if (st.people && st.people[other] && st.people[other].confirmed) { lines.push(id + " (partner joined, skipped)"); continue; }
        if (!inviteLive(inv)) { lines.push(id + " (link expired, skipped)"); continue; }
        const inviterKey: PersonKey = other === "mark" ? "nikita" : "mark";
        const inviter = st.people && st.people[inviterKey];
        const sub = st.pushSubs && st.pushSubs[inviterKey];
        if (!inviter || !inviter.confirmed) continue;
        if (!sub) { lines.push(id + " (" + String(inviter.name || "?").split(" ")[0] + ": notifications off)"); continue; }
        const tz = inviter.tz || "UTC";
        const until = new Date(Date.parse(inv.at) + INVITE_TTL_MS);
        let untilText = "";
        try { untilText = until.toLocaleString("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); } catch { untilText = until.toISOString().slice(0, 16).replace("T", " ") + " UTC"; }
        const hr = localHour(inviter.tz);
        const inWindow = hr >= 9 && hr < 21;
        let pLang = inviter.language ? langCodeForName(String(inviter.language)) : null;
        if (pLang === "pt" && /Portugal$/i.test(String(inviter.location || ""))) pLang = "pt-PT";
        if (pLang && /^(gib|tlh)$/.test(pLang)) pLang = null;
        const first = String(inviter.name || "").split(" ")[0];
        const w = invitedLabel(st.relationship);
        const sTitle = "Thank you for your patience" + (first ? ", " + first : "");
        const sBody = "We're deeply grateful. Your invite works. Status: link active ✅ · App Store reached ✅ · " + w + " can join until " + untilText + ".";
        let preview = "";
        if (mode === "dry" && pLang && pLang !== "en") {
          const tr = await Promise.race([uiTranslateBatch([sTitle, sBody], pLang).catch(() => [] as string[]), new Promise<string[]>((r) => setTimeout(() => r([]), 15000))]);
          preview = tr[0] ? " → " + tr[0] + " / " + (tr[1] || "") : " (translation not ready)";
        }
        lines.push(id + " (" + (first || "?") + ", " + tz + " " + hr + "h" + (inWindow ? "" : ", later") + ", " + (pLang || "en") + " | " + sTitle + " / " + sBody + preview + ")");
        if (mode !== "send" || !inWindow) continue;
        const res = await sendPush(sub, { title: sTitle, body: sBody, tag: "invite-thanks", url: "/r/" + id + "/", ...(pLang && pLang !== "en" ? { lang: pLang } : {}) } as any);
        if (res.ok || res.gone) await saveState(id, (s2: any) => { s2.inviteThanksSent = new Date().toISOString(); if (res.gone && s2.pushSubs) delete s2.pushSubs[inviterKey]; });
        if (res.ok) sent++; else failed++;
        console.log("[invite-thanks] room=" + id + " " + (res.ok ? "sent" : res.gone ? "gone (app removed)" : "failed"));
      }
    }
    console.log("[invite-thanks] " + mode + ": " + lines.join(" | ") + (mode === "send" ? "; sent " + sent + ", failed " + failed : ""));
  } catch (err) { console.error("[invite-thanks] failed", err); }
}
setTimeout(inviteThanksSweep, 80 * 1000);
setInterval(inviteThanksSweep, 15 * 60 * 1000);

// Rooms nobody ever signed up in (someone tapped "Invite your first Nearune
// partner" and left the form) are removed 24 hours after the last sign-up
// activity in them. Nothing was entered, so nothing is lost; if the person
// comes back later the app simply makes them a new room. Checked hourly.
async function purgeEmptyRooms(): Promise<void> {
  try {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    let removed = 0;
    for (const id of await listRoomIds()) {
      if (!id) continue;
      const st = await loadState(id);
      if (!st.createdAt) continue;
      const times = [new Date(st.createdAt).getTime()].concat(Object.values((st as any).funnel || {}).map((v: any) => new Date(String(v)).getTime()).filter((n: number) => isFinite(n)));
      if (Math.max(...times) > cutoff) continue;
      const people = Object.values(st.people || {}).filter(Boolean).length;
      const pending = Object.keys(st.pendingInvite || {}).length + Object.keys(st.pendingConfirm || {}).length;
      if (people > 0 || pending > 0 || Object.keys(st.answers || {}).length > 0 || st.puzzleCurrentId) continue;
      await deleteRoom(id);
      removed++;
      console.log("[room-purge] removed empty room " + id + " (created " + st.createdAt + ")");
    }
    if (removed) regToday.day = ""; // recount today's rooms next time
  } catch (err) {
    console.error("[room-purge] failed", err);
  }
}
// Emails kept for reminders are dropped after 7 days even if never confirmed.
async function purgeStaleEmails(): Promise<void> {
  try {
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    for (const id of await listRoomIds()) {
      const st = await loadState(id);
      for (const k of ["mark", "nikita"] as PersonKey[]) {
        const e = st.pendingConfirm && st.pendingConfirm[k];
        if (e && e.email && new Date(e.at).getTime() < cutoff) {
          await saveState(id, (s) => { const x = s.pendingConfirm && s.pendingConfirm[k]; if (x) delete x.email; });
          console.log("[email-purge] dropped kept email for room " + (id || "main") + " " + k);
        }
      }
    }
  } catch (err) {
    console.error("[email-purge] failed", err);
  }
}
// "Make a friend" no-shows: if one person signed up but their match hasn't
// within 24 hours of being matched, close the room and tell the person who
// showed up, so they can find a new friend instead of waiting forever.
const FRIEND_NO_SHOW_MS = 24 * 60 * 60 * 1000;
async function sweepFriendNoShows(): Promise<void> {
  try {
    const now = Date.now();
    for (const id of await listRoomIds()) {
      if (!id) continue;
      let st: any;
      try { st = await loadState(id); } catch { continue; }
      if (st.origin !== "friend" || st.closed || st.friendWaiting) continue;
      const keys: PersonKey[] = ["mark", "nikita"];
      const joined = keys.filter((k) => st.people && st.people[k]);
      if (joined.length === 2) continue;
      const missing = keys.filter((k) => !(st.people && st.people[k]));
      const invAt = missing
        .map((k) => st.pendingInvite && (st.pendingInvite as any)[k] && (st.pendingInvite as any)[k].at)
        .filter(Boolean)
        .map((a: string) => new Date(a).getTime());
      const matchedAt = invAt.length ? Math.min(...invAt) : (st.createdAt ? new Date(st.createdAt).getTime() : NaN);
      if (!isFinite(matchedAt) || now - matchedAt < FRIEND_NO_SHOW_MS) continue;
      await saveState(id, (s) => { s.closed = true; s.closedBy = "no_show"; });
      console.log("[friend] no-show closed room=" + id + " joined=" + joined.length + " waited=" + Math.round((now - matchedAt) / 3600000) + "h");
      for (const k of joined) {
        const sub = st.pushSubs && st.pushSubs[k];
        if (!sub) continue;
        sendPush(sub, {
          title: "Your match didn't show up",
          body: "Sorry about that. Tap to find a new friend on Nearune.",
          tag: "friend-no-show",
        }).then((r) => { if (r.gone) dropDeadPush(id, k, sub, "friend no-show"); }).catch(() => {});
      }
    }
  } catch (err) {
    console.error("[friend-no-show] failed", err);
  }
}
// One-time apology notes (Nov 23, 2026; wording approved by Mark). Each listed room gets a note at the top of the room
// (until dismissed on that phone) and a push to anyone there who turned notifications on. Runs once, ever: a side
// file records that it was done, so restarts don't send it again.
const APOLOGY_FILE = "apology-2026-11-23.json";
const APOLOGIES: { rooms: string[]; title: string; body: string }[] = [
  {
    rooms: ["tidykite74", "cleverviolet46", "velvetlantern74", "breezyacorn62"],
    title: "Sorry about the invite trouble",
    body: "Yesterday Nearune wouldn't accept a phone number in the invite box. That's fixed: you can now text your invite straight from your room. Your link works for 3 days.",
  },
  {
    rooms: ["velvetmoon24", "mellowlotus85"],
    title: "Sorry, your match isn't coming back",
    body: "The person you were matched with left Nearune. Tap Make a friend again and we'll find you someone who's here, or start a room with someone you know.",
  },
];
async function sendApologiesOnce(): Promise<void> {
  try {
    if (await readSideFile(APOLOGY_FILE).catch(() => null)) return;
    const pushed = new Set<string>();
    let notes = 0, pushes = 0;
    for (const a of APOLOGIES) {
      for (const rid of a.rooms) {
        if (!(await roomExists(rid))) { console.log("[apology] room " + rid + " is gone, skipped"); continue; }
        const st = await saveState(rid, (s) => { s.notice = { id: APOLOGY_FILE, title: a.title, body: a.body, at: new Date().toISOString() }; });
        notes++;
        for (const who of ["mark", "nikita"] as PersonKey[]) {
          const sub: any = st.pushSubs && st.pushSubs[who];
          if (!sub) continue;
          const key = sub.token || sub.endpoint || "";
          if (!key || pushed.has(key)) continue;
          pushed.add(key);
          const res = await sendPush(sub, { title: a.title, body: a.body, tag: "apology", url: "/r/" + rid + "/" } as any);
          if (res.ok) pushes++;
          if (res.gone) await dropDeadPush(rid, who, sub, "apology");
          console.log("[apology] room " + rid + " " + who + " push " + (res.ok ? "sent" : "failed"));
        }
      }
    }
    await writeSideFile(APOLOGY_FILE, JSON.stringify({ at: new Date().toISOString(), notes, pushes }));
    console.log("[apology] done: " + notes + " room notes, " + pushes + " pushes sent");
  } catch (e) {
    console.error("[apology] failed", e);
  }
}
setTimeout(sendApologiesOnce, 90 * 1000);

// One-time alert (Mark, Nov 26): the invite link now holds the invite for the
// phone as soon as it's opened, so an app install lands in the right room.
// Tell everyone still waiting on their person to send their link again. The
// list of rooms is fixed the first time this runs; each inviter gets it once,
// between 9am and 9pm their time, within 48 hours. A side file keeps track,
// so restarts never send it twice.
const RESEND_ALERT_FILE = "alert-invite-2026-11-26.json";
const RESEND_ALERT = {
  title: "Your invite works better now",
  body: "If your person installed the app and ended up alone, send your link again. It now opens straight into your room.",
};
async function sendResendAlert(): Promise<void> {
  try {
    let rec: { start: number; targets: { rid: string; who: PersonKey }[]; done: string[] } | null = null;
    try { rec = JSON.parse((await readSideFile(RESEND_ALERT_FILE)) || "null"); } catch { rec = null; }
    const now = Date.now();
    if (!rec) {
      const targets: { rid: string; who: PersonKey }[] = [];
      for (const id of await listRoomIds()) {
        let st: any;
        try { st = await loadState(id); } catch { continue; }
        if (!st || st.origin === "friend" || st.closed || !st.pendingInvite) continue;
        for (const other of ["mark", "nikita"] as PersonKey[]) {
          const inv = st.pendingInvite[other];
          if (!inv || !inv.token) continue;
          if (st.people && st.people[other] && st.people[other].confirmed) continue;
          targets.push({ rid: id, who: other === "mark" ? "nikita" : "mark" });
        }
      }
      rec = { start: now, targets, done: [] };
      console.log("[resend-alert] " + targets.length + " rooms waiting on their person: " + targets.map((t) => t.rid).join(", "));
    }
    if (now - rec.start > 48 * 60 * 60 * 1000) return;
    for (const t of rec.targets) {
      const key = t.rid + ":" + t.who;
      if (rec.done.includes(key)) continue;
      let st: any;
      try { st = await loadState(t.rid); } catch { rec.done.push(key); continue; }
      const other: PersonKey = t.who === "mark" ? "nikita" : "mark";
      if (!st || st.closed || (st.people && st.people[other] && st.people[other].confirmed)) { rec.done.push(key); console.log("[resend-alert] room " + t.rid + " already joined, skipped"); continue; }
      const me = st.people && st.people[t.who];
      const h = localHour(me && me.tz);
      if (h < 9 || h >= 21) continue;
      const st2 = await saveState(t.rid, (s) => { s.notice = { id: RESEND_ALERT_FILE, title: RESEND_ALERT.title, body: RESEND_ALERT.body, at: new Date().toISOString() }; });
      const sub: any = st2.pushSubs && st2.pushSubs[t.who];
      let how = "room note only (no notifications on)";
      if (sub) {
        const res = await sendPush(sub, { title: RESEND_ALERT.title, body: RESEND_ALERT.body, tag: "invite-nudge", url: "/r/" + t.rid + "/?resend=1" } as any);
        how = res.ok ? "push sent" : "push failed";
        if (res.gone) await saveState(t.rid, (s) => { if (s.pushSubs) delete s.pushSubs[t.who]; });
      }
      rec.done.push(key);
      console.log("[resend-alert] room " + t.rid + " " + how);
    }
    await writeSideFile(RESEND_ALERT_FILE, JSON.stringify(rec));
  } catch (e) {
    console.error("[resend-alert] failed", e);
  }
}
// One-time alert (Mark, Dec 11): the invite card was cut off on phones (popups did not
// scroll), so people could not send their invite. Fixed Dec 11. Say sorry and ask every
// room still waiting on its second person to send the invite again. Same shape as the
// Nov 26 alert above: the list of rooms is fixed the first time it runs; each inviter
// gets it once (a note at the top of the room, plus a push if notifications are on),
// between 9am and 9pm their time, within 48 hours; a side file keeps track, so restarts
// never send it twice. Off unless the Railway variable INVITE_SORRY is set:
//   INVITE_SORRY=dry  -> only logs who would get it ("[invite-sorry] dry ...")
//   INVITE_SORRY=send -> sends it
const SORRY_ALERT_FILE = "alert-invite-2026-12-11.json";
const SORRY_ALERT = {
  title: "Sorry about the invite trouble",
  body: "Sending an invite on Nearune was harder than it should have been. That's fixed now. Please give us another chance: open your room and send your invite again.",
};
// Mark's own test rooms never get it; neither does anyone whose name starts with "Test".
// Dec 12: added the other test rooms named in CLAUDE.md; checked again when sending,
// since the list of rooms was fixed the first time it ran.
const SORRY_SKIP_ROOMS = ["cosmiccomet14", "speedydaisy24", "tester1", "cosmicyarrow60", "mossyraven11", "tidydune93"];
let sorryDryLogged = false;
async function sorryTargets(): Promise<{ rid: string; who: PersonKey }[]> {
  const targets: { rid: string; who: PersonKey }[] = [];
  for (const id of await listRoomIds()) {
    if (!id || SORRY_SKIP_ROOMS.includes(id)) continue;
    let st: any;
    try { st = await loadState(id); } catch { continue; }
    if (!st || st.origin === "friend" || st.closed) continue;
    const inRoom = (["mark", "nikita"] as PersonKey[]).filter((k) => st.people && st.people[k] && st.people[k].confirmed);
    if (inRoom.length !== 1) continue; // only rooms with one person, still waiting on the other
    const who = inRoom[0];
    if (/^test/i.test(String(st.people[who].name || "").trim())) continue;
    targets.push({ rid: id, who });
  }
  return targets;
}
async function sendSorryAlert(): Promise<void> {
  try {
    const mode = (Bun.env.INVITE_SORRY || "").trim().toLowerCase();
    if (mode !== "dry" && mode !== "send") return;
    if (mode === "dry") {
      if (sorryDryLogged) return;
      sorryDryLogged = true;
      const t = await sorryTargets();
      console.log("[invite-sorry] dry: " + t.length + " rooms waiting on their person would get it: " + t.map((x) => x.rid).join(", "));
      return;
    }
    let rec: { start: number; targets: { rid: string; who: PersonKey }[]; done: string[] } | null = null;
    try { rec = JSON.parse((await readSideFile(SORRY_ALERT_FILE)) || "null"); } catch { rec = null; }
    const now = Date.now();
    if (!rec) {
      const targets = await sorryTargets();
      rec = { start: now, targets, done: [] };
      console.log("[invite-sorry] " + targets.length + " rooms waiting on their person: " + targets.map((t) => t.rid).join(", "));
    }
    if (now - rec.start > 48 * 60 * 60 * 1000) return;
    let notes = 0, pushes = 0;
    for (const t of rec.targets) {
      const key = t.rid + ":" + t.who;
      if (rec.done.includes(key)) continue;
      if (SORRY_SKIP_ROOMS.includes(t.rid)) { rec.done.push(key); console.log("[invite-sorry] room " + t.rid + " is a test room, skipped"); continue; }
      let st: any;
      try { st = await loadState(t.rid); } catch { rec.done.push(key); continue; }
      const other: PersonKey = t.who === "mark" ? "nikita" : "mark";
      if (!st || st.closed || !(st.people && st.people[t.who]) || (st.people[other] && st.people[other].confirmed)) { rec.done.push(key); console.log("[invite-sorry] room " + t.rid + " joined or closed since, skipped"); continue; }
      const h = localHour(st.people[t.who].tz);
      if (h < 9 || h >= 21) continue;
      const st2 = await saveState(t.rid, (s) => { s.notice = { id: SORRY_ALERT_FILE, title: SORRY_ALERT.title, body: SORRY_ALERT.body, at: new Date().toISOString() }; });
      notes++;
      const sub: any = st2.pushSubs && st2.pushSubs[t.who];
      let how = "room note only (no notifications on)";
      // No second apology push the same day: INVITE_STUCK may have just sent one (the note still shows).
      const stuckRecent = (st2 as any).inviteStuckSent && Date.now() - Date.parse((st2 as any).inviteStuckSent) < 20 * 60 * 60 * 1000;
      if (sub && stuckRecent) how = "room note only (INVITE_STUCK push under 20h ago)";
      if (sub && !stuckRecent) {
        // In the person's own language (Dec 12), like the other one-time pushes: the
        // language-by-subscription cache is empty after a restart, so this went out in English.
        const me: any = st2.people && st2.people[t.who];
        let pLang = me && me.language ? langCodeForName(String(me.language)) : null;
        if (pLang === "pt" && /Portugal$/i.test(String((me && me.location) || ""))) pLang = "pt-PT";
        if (pLang && /^(gib|tlh)$/.test(pLang)) pLang = null;
        const res = await sendPush(sub, { title: SORRY_ALERT.title, body: SORRY_ALERT.body, tag: "invite-nudge", url: "/r/" + t.rid + "/?resend=1", ...(pLang && pLang !== "en" ? { lang: pLang } : {}) } as any);
        how = res.ok ? "push sent" + (pLang && pLang !== "en" ? " (" + pLang + ")" : "") : "push failed";
        if (res.ok) await saveState(t.rid, (s: any) => { s.inviteSorryPushAt = new Date().toISOString(); });
        if (res.ok) pushes++;
        if (res.gone) await saveState(t.rid, (s) => { if (s.pushSubs) delete s.pushSubs[t.who]; });
      }
      rec.done.push(key);
      console.log("[invite-sorry] room " + t.rid + " " + how);
    }
    await writeSideFile(SORRY_ALERT_FILE, JSON.stringify(rec));
    if (notes) console.log("[invite-sorry] this pass: " + notes + " room notes, " + pushes + " pushes; " + rec.done.length + " of " + rec.targets.length + " done");
  } catch (e) {
    console.error("[invite-sorry] failed", e);
  }
}
// One extra reminder (Mark approved, Nov 29): room kindlantern68's friend in
// Portugal opened the invite and reached the join form but didn't finish.
// One push to the inviter, in Portuguese, once (side file), 9am-9pm their
// time, only while the friend still hasn't joined and the invite is live.
const ONE_REMINDER_FILE = "alert-kindlantern68-2026-11-29.json";
async function sendOneReminder(): Promise<void> {
  try {
    if (await readSideFile(ONE_REMINDER_FILE)) return;
    const rid = "kindlantern68";
    const st: any = await loadState(rid);
    if (!st || st.closed || !st.pendingInvite) { await writeSideFile(ONE_REMINDER_FILE, JSON.stringify({ at: new Date().toISOString(), result: "skipped: no pending invite" })); return; }
    const pending = (["mark", "nikita"] as PersonKey[]).find((k) => st.pendingInvite[k] && st.pendingInvite[k].token && inviteLive(st.pendingInvite[k]) && !(st.people && st.people[k] && st.people[k].confirmed));
    if (!pending) { await writeSideFile(ONE_REMINDER_FILE, JSON.stringify({ at: new Date().toISOString(), result: "skipped: friend joined or invite expired" })); return; }
    const inviter: PersonKey = pending === "mark" ? "nikita" : "mark";
    const me = st.people && st.people[inviter];
    const h = localHour(me && me.tz);
    if (h < 9 || h >= 21) return;
    const sub: any = st.pushSubs && st.pushSubs[inviter];
    let result = "no notifications on";
    if (sub) {
      // Already Portuguese (written for this person): lang "en" skips re-translation.
      const res = await sendPush(sub, { title: "O seu convite ainda está à espera", body: "Envie uma mensagem ao seu amigo a pedir para tocar no link do convite. Entrar demora menos de um minuto.", tag: "invite-nudge", url: "/r/" + rid + "/?resend=1", badge: 1, lang: "en" } as any);
      result = res.ok ? "push sent" : "push failed";
    }
    await writeSideFile(ONE_REMINDER_FILE, JSON.stringify({ at: new Date().toISOString(), result }));
    console.log("[one-reminder] room " + rid + " " + result);
  } catch (e) { console.error("[one-reminder] failed", e); }
}
setTimeout(sendOneReminder, 90 * 1000);
// Second one (Mark approved, Nov 29): Monday Nov 30 from 10am Lisbon, in
// Portuguese, about the easier invite page. It takes the place of the
// scheduled day-2 reminder (so they don't get two that day); the last-day
// one still goes.
const ONE_REMINDER2_FILE = "alert-kindlantern68-2026-11-30.json";
async function sendOneReminder2(): Promise<void> {
  try {
    if (Date.now() < Date.parse("2026-11-30T10:00:00Z")) return;
    if (await readSideFile(ONE_REMINDER2_FILE)) return;
    const rid = "kindlantern68";
    const st: any = await loadState(rid);
    const pending = st && !st.closed && st.pendingInvite ? (["mark", "nikita"] as PersonKey[]).find((k) => st.pendingInvite[k] && st.pendingInvite[k].token && inviteLive(st.pendingInvite[k]) && !(st.people && st.people[k] && st.people[k].confirmed)) : undefined;
    if (!pending) { await writeSideFile(ONE_REMINDER2_FILE, JSON.stringify({ at: new Date().toISOString(), result: "skipped: friend joined or invite expired" })); console.log("[one-reminder2] skipped"); return; }
    const inviter: PersonKey = pending === "mark" ? "nikita" : "mark";
    const me = st.people && st.people[inviter];
    const h = localHour(me && me.tz);
    if (h < 9 || h >= 21) return;
    const sub: any = st.pushSubs && st.pushSubs[inviter];
    let result = "no notifications on";
    if (sub) {
      const res = await sendPush(sub, { title: "O seu convite ficou ainda mais fácil de aceitar", body: "O seu amigo pode entrar diretamente no browser, sem descarregar nada. Lembre-o de tocar no link.", tag: "invite-nudge", url: "/r/" + rid + "/?resend=1", badge: 1, lang: "en" } as any);
      result = res.ok ? "push sent" : "push failed";
      const tok = st.pendingInvite[pending].token;
      if (res.ok) await saveState(rid, (s: any) => { if (s.inviteNudgeToken === tok && (s.inviteNudgeCount || 0) < 2) s.inviteNudgeCount = 2; });
    }
    await writeSideFile(ONE_REMINDER2_FILE, JSON.stringify({ at: new Date().toISOString(), result }));
    console.log("[one-reminder2] room " + rid + " " + result);
  } catch (e) { console.error("[one-reminder2] failed", e); }
}
setInterval(sendOneReminder2, 15 * 60 * 1000);

// One-time re-engagement (Mark approved, Nov 29): one alert per person with
// notifications on, in their own language (sendPush translates), between
// 9am and 9pm their time, within 48 hours. The list is fixed on the first
// run; a side file makes sure no one gets it twice. Skips test rooms, closed
// rooms, kindlantern68 (its own reminder is scheduled) and anyone who got
// an invite reminder in the last 24 hours.
//   paired: both in, nobody has answered yet
//   lapsed: answered before, nothing in the last 3 days
//   waiting: invite sent or never sent, nobody joined -> Make a friend
const REENGAGE2_FILE = "alert-reengage-2026-11-29.json";
type Re2 = { rid: string; who: PersonKey; kind: "paired" | "lapsed" | "waiting" };
async function reengageAll(): Promise<void> {
  try {
    let rec: { start: number; targets: Re2[]; done: Record<string, string> } | null = null;
    try { rec = JSON.parse((await readSideFile(REENGAGE2_FILE)) || "null"); } catch { rec = null; }
    const now = Date.now();
    const DAY = 24 * 60 * 60 * 1000;
    const isTest = (st: any) => ["mark", "nikita"].some((k) => st.people && st.people[k] && /^(test|reviewer)\b/i.test(String(st.people[k].name || "").trim()));
    if (!rec) {
      const targets: Re2[] = [];
      // One alert per phone, even when someone has several rooms.
      const seenSub = new Set<string>();
      const subId = (x: any) => x ? String(x.token || x.endpoint || "") : "";
      for (const id of await listRoomIds()) {
        let st: any; try { st = await loadState(id); } catch { continue; }
        if (!st || st.closed || id === "kindlantern68" || isTest(st) || st.friendWaiting) continue;
        const ppl = st.people || {};
        const both = ppl.mark && ppl.mark.confirmed && ppl.nikita && ppl.nikita.confirmed;
        const days = Object.keys(st.answers || {}).filter((d) => { const a = st.answers[d]; return a && ((a.mark && a.mark.text) || (a.nikita && a.nikita.text)); }).sort();
        for (const k of ["mark", "nikita"] as PersonKey[]) {
          if (!(ppl[k] && ppl[k].confirmed) || !(st.pushSubs && st.pushSubs[k])) continue;
          const sk = subId(st.pushSubs[k]);
          if (!sk || seenSub.has(sk)) continue;
          seenSub.add(sk);
          if (both && days.length === 0) targets.push({ rid: id, who: k, kind: "paired" });
          else if (both && days.length && Date.parse(days[days.length - 1] + "T12:00:00Z") < now - 3 * DAY) targets.push({ rid: id, who: k, kind: "lapsed" });
          else if (!both && st.origin !== "friend") targets.push({ rid: id, who: k, kind: "waiting" });
        }
      }
      rec = { start: now, targets, done: {} };
      const c = (x: string) => targets.filter((t) => t.kind === x).length;
      console.log("[reengage2] " + targets.length + " people: paired " + c("paired") + ", lapsed " + c("lapsed") + ", waiting " + c("waiting"));
    }
    if (now - rec.start > 2 * DAY) return;
    for (const t of rec.targets) {
      const key = t.rid + ":" + t.who;
      if (rec.done[key]) continue;
      let st: any; try { st = await loadState(t.rid); } catch { rec.done[key] = "gone"; continue; }
      if (!st || st.closed) { rec.done[key] = "closed"; continue; }
      const me = st.people && st.people[t.who];
      const other: PersonKey = t.who === "mark" ? "nikita" : "mark";
      const op = st.people && st.people[other];
      // Things changed since the list was made: skip rather than send something stale.
      if (t.kind === "waiting" && op && op.confirmed) { rec.done[key] = "partner joined"; continue; }
      if (t.kind === "paired" && Object.keys(st.answers || {}).length) { rec.done[key] = "answered"; continue; }
      if (st.inviteNudgeAt && now - Date.parse(st.inviteNudgeAt) < DAY) continue;
      const h = localHour(me && me.tz);
      if (h < 9 || h >= 21) continue;
      const sub: any = st.pushSubs && st.pushSubs[t.who];
      if (!sub) { rec.done[key] = "notifications off"; continue; }
      const on = String((op && op.name) || "").split(" ")[0] || "Your partner";
      const msg = t.kind === "paired"
        ? { title: on + " is in your room", body: "Answer today's question and see each other's answers.", url: "/r/" + t.rid + "/" }
        : t.kind === "lapsed"
        ? { title: on + " would love to hear from you", body: "Today's question is waiting for you two. It takes a minute.", url: "/r/" + t.rid + "/" }
        : { title: "No one to invite right now?", body: "Get matched with someone new while you wait. One question a day, answered together.", url: "/home?friend=1" };
      const res = await sendPush(sub, { ...msg, tag: "reengage", badge: 1 } as any);
      rec.done[key] = res.ok ? "sent" : "failed";
      if (res.gone) await saveState(t.rid, (s) => { if (s.pushSubs) delete s.pushSubs[t.who]; });
      console.log("[reengage2] " + t.kind + " room " + t.rid + " " + rec.done[key]);
    }
    await writeSideFile(REENGAGE2_FILE, JSON.stringify(rec));
  } catch (e) { console.error("[reengage2] failed", e); }
}
setTimeout(reengageAll, 4 * 60 * 1000);
setInterval(reengageAll, 30 * 60 * 1000);
setInterval(sendOneReminder, 30 * 60 * 1000);
setTimeout(sendResendAlert, 2 * 60 * 1000);
setInterval(sendResendAlert, 60 * 60 * 1000);
setTimeout(sendSorryAlert, 150 * 1000);
setInterval(sendSorryAlert, 30 * 60 * 1000);
setTimeout(sweepFriendNoShows, 3 * 60 * 1000);
setInterval(sweepFriendNoShows, 60 * 60 * 1000);
setTimeout(purgeStaleEmails, 6 * 60 * 1000);
setInterval(purgeStaleEmails, 24 * 60 * 60 * 1000);
setTimeout(purgeEmptyRooms, 5 * 60 * 1000);
setInterval(purgeEmptyRooms, 60 * 60 * 1000);

// ---- App-icon badge: always the true total, refreshed regularly ----------
// The icon number is the sum of the phone owner's OWN to-dos across all
// their rooms, the same things as the red badges on the home-screen tiles
// (home-page.ts's todoCount): today's question not answered yet, their turn
// at Never Have I Ever, and the puzzle waiting for a photo. It never counts
// what the other person still has to do. Scanned from storage (a short cache
// keeps a burst of pushes from re-reading every room).
function ownTodos(st: State, me: PersonKey): number {
  const other: PersonKey = me === "mark" ? "nikita" : "mark";
  if (st.closed || !st.people || !st.people[me] || !st.people[other]) return 0;
  let n = 0;
  const day = todayKeyFor(st);
  const a = st.answers && st.answers[day];
  if (!(a && a[me] && a[me]!.text)) n++;
  const votes = (st.nhie && st.nhie.votes) || {};
  if (votes[other] && !votes[me]) n++;
  if (!friendLimited(st) && !st.puzzleCurrentId) n++;
  return n;
}
// A push service said this phone's subscription is dead (the app was removed,
// or notifications were reset): forget it so nothing keeps retrying it.
// Only removes it if it's still the same subscription (the person may have
// turned notifications back on since).
async function dropDeadPush(roomId: string, who: PersonKey, sub: any, why: string): Promise<void> {
  const key = sub && (sub.token || sub.endpoint);
  if (!key) return;
  try {
    let dropped = false;
    await saveState(roomId, (s: any) => {
      const cur = s.pushSubs && s.pushSubs[who];
      if (cur && (cur.token || cur.endpoint) === key) { delete s.pushSubs[who]; dropped = true; }
    });
    if (dropped) console.log("[push] dropped dead " + (sub.kind || "web") + " subscription room=" + (roomId || "(original)") + " who=" + who + " (" + why + ")");
  } catch (e) {}
}
let badgeScan: { at: number; byToken: Map<string, number>; owners: Map<string, { id: string; who: PersonKey }[]> } | null = null;
async function scanBadges(force = false): Promise<Map<string, number>> {
  if (!force && badgeScan && Date.now() - badgeScan.at < 3000) return badgeScan.byToken;
  const byToken = new Map<string, number>();
  const owners = new Map<string, { id: string; who: PersonKey }[]>();
  const ids = await listRoomIds();
  for (const id of ids) {
    try {
      const st = await loadState(id);
      if (st.closed || !st.pushSubs) continue;
      for (const who of ["mark", "nikita"] as PersonKey[]) {
        const sub: any = st.pushSubs[who];
        if (!sub || sub.kind !== "apns" || !sub.token) continue;
        byToken.set(sub.token, (byToken.get(sub.token) || 0) + ownTodos(st, who));
        owners.set(sub.token, [...(owners.get(sub.token) || []), { id, who }]);
      }
    } catch (e) {}
  }
  badgeScan = { at: Date.now(), byToken, owners };
  return byToken;
}
setBadgeResolver(async (token) => {
  const m = await scanBadges();
  return m.has(token) ? m.get(token)! : null;
});
// Every 10 minutes, push the right number to any device whose icon is out of
// date (a missed push, a new day, an answer on another device).
const lastBadgeSent = new Map<string, number>();
async function badgeSweep() {
  if (!anyPushConfigured) return;
  try {
    const m = await scanBadges(true);
    for (const [token, n] of m) {
      if (lastBadgeSent.get(token) === n) continue;
      const r = await sendPush({ kind: "apns", token } as any, { title: "", body: "", badge: n, tag: "badge-sync", silent: true });
      if (r.ok) lastBadgeSent.set(token, n);
      // Apple says this iPhone no longer has the app (410 Unregistered):
      // forget the token in every room that holds it, so this sweep stops
      // retrying it every 10 minutes (Dec 12 daily check found two).
      if (r.gone) {
        lastBadgeSent.delete(token);
        for (const o of (badgeScan && badgeScan.owners.get(token)) || []) await dropDeadPush(o.id, o.who, { kind: "apns", token }, "badge sync: app removed");
      }
    }
  } catch (err) {
    console.error("[badge-sweep] failed", err);
  }
}
setTimeout(badgeSweep, 60 * 1000);
setInterval(badgeSweep, 10 * 60 * 1000);
// Vicini groups: the daily nudge and icon numbers (src/circle-notify.ts).
setTimeout(() => { viciniSweep().catch(() => {}); }, 100 * 1000);
setInterval(() => { viciniSweep().catch(() => {}); }, 10 * 60 * 1000);
// Forget what was last sent every 6 hours so a badge that was cleared by hand
// or never arrived gets corrected even when the number hasn't changed.
setInterval(() => lastBadgeSent.clear(), 6 * 60 * 60 * 1000);

startQaSchedule();
startStatsSchedule();


// Removes a person's shared video (when they share a photo instead, or
// remove what they shared).
async function deleteSharedVideo(roomId: string, who: PersonKey): Promise<void> {
  try {
    if (useS3 && s3) await s3.file(videoKey(roomId, who)).delete();
    else await Bun.file(localVideoPath(roomId, who)).delete();
  } catch {}
}


// Converts a shared video to H.264 + AAC in an MP4 (at most 1280px on the
// long side), the one format every iPhone and Android plays. iPhones often
// record HEVC, which many Android phones can't play. Runs ffmpeg (installed
// on Railway via RAILPACK_DEPLOY_APT_PACKAGES=ffmpeg). Swaps the stored file
// only if the person hasn't shared something else in the meantime.
async function convertSharedVideo(roomId: string, who: PersonKey, sharedAt: string, bytes: Uint8Array): Promise<void> {
  const ff = Bun.which("ffmpeg");
  if (!ff) { console.log("[video] ffmpeg not installed: video kept as uploaded"); return; }
  const tag = (roomId || "legacy") + "-" + who + "-" + Date.now();
  const inPath = "/tmp/nr-video-in-" + tag;
  const outPath = "/tmp/nr-video-out-" + tag + ".mp4";
  const started = Date.now();
  try {
    await Bun.write(inPath, bytes);
    const proc = Bun.spawn([ff, "-y", "-loglevel", "error", "-i", inPath, "-t", "61",
      "-vf", "scale='min(1280,iw)':'min(1280,ih)':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", outPath], { stdout: "ignore", stderr: "pipe" });
    const killer = setTimeout(() => { try { proc.kill(); } catch {} }, 240000);
    const code = await proc.exited;
    clearTimeout(killer);
    if (code !== 0) {
      let err = "";
      try { err = (await new Response(proc.stderr).text()).slice(0, 300); } catch {}
      console.log("[video] ffmpeg exit " + code + ": " + err);
      return;
    }
    const out = new Uint8Array(await Bun.file(outPath).arrayBuffer());
    if (out.length < 1000) { console.log("[video] converted file empty"); return; }
    const now = await loadState(roomId);
    const p = now.people && now.people[who];
    if (!p || p.photoKind !== "video" || p.photoAt !== sharedAt) return; // replaced meanwhile
    if (useS3 && s3) await s3.file(videoKey(roomId, who)).write(out, { type: "video/mp4" });
    else await Bun.write(localVideoPath(roomId, who), out);
    await saveState(roomId, (s) => {
      const q = s.people && s.people[who];
      if (q && q.photoKind === "video" && q.photoAt === sharedAt) { q.videoType = "video/mp4"; q.videoV = Date.now(); }
    });
    console.log("[video] converted room=" + (roomId || "legacy") + " who=" + who + " " + Math.round(bytes.length / 1024) + "KB -> " + Math.round(out.length / 1024) + "KB in " + Math.round((Date.now() - started) / 1000) + "s");
  } finally {
    try { await Bun.file(inPath).delete(); } catch {}
    try { await Bun.file(outPath).delete(); } catch {}
  }
}


// ---- Permanent room numbers ---------------------------------------------
// Each room gets a number once someone signs up in it (#1, #2, ...), kept in
// the room and never changed, so the admin page's "Room 12" always means the
// same room. Rooms without one are numbered in the order they were made
// (the original room first). Runs right after a sign-up and hourly.
let numbering: Promise<void> = Promise.resolve();
function numberRooms(): Promise<void> {
  numbering = numbering.then(async () => {
    try {
      const rooms: { id: string; no?: number; created: number }[] = [];
      for (const id of await listRoomIds()) {
        let st: any;
        try { st = await loadState(id); } catch { continue; }
        if (!Object.values(st.people || {}).some((p: any) => p && p.name)) continue;
        rooms.push({ id, no: st.roomNo, created: id === "" ? 0 : (st.createdAt ? Date.parse(st.createdAt) : 1) });
      }
      let next = rooms.reduce((m, r) => Math.max(m, r.no || 0), 0) + 1;
      for (const r of rooms.filter((r) => !r.no).sort((a, b) => a.created - b.created || a.id.localeCompare(b.id))) {
        const n = next++;
        await saveState(r.id, (s) => { if (!s.roomNo) s.roomNo = n; });
        console.log("[room-number] " + (r.id || "main") + " is room #" + n);
      }
    } catch (err) {
      console.error("[room-number] failed", err);
    }
  });
  return numbering;
}
setTimeout(numberRooms, 2 * 60 * 1000);
setInterval(numberRooms, 60 * 60 * 1000);

// A room just got its first sign-up: number it, and recount today's rooms
// for the daily cap and the "N new rooms today" Slack note.
// Morning summary for #nearune-daily-summary: yesterday's count for every
// step, plus how many rooms came back on day 2 and day 7.
// Marketing blitz goal (Mark, Nov 28): 12 people who joined a room from an
// invite, counting rooms created since the tracking fix (Nov 26, 7:56 PM PT).
// Make a friend matches and test/reviewer rooms don't count.
const INVITE_GOAL = 12;
// speedydaisy24: Google Play reviewer. speedyiris23, dandypebble86: Mark's own test invites (Dec 2-3).
// tester1, cosmicyarrow60, mossyraven11, tidydune93: Mark's own test rooms (see CLAUDE.md).
// merrybadger83 ("Jacob Berenstein") and merrycomet27 ("Steve"): Mark's own tests (Dec 12).
// Dec 4: goldenbadger81, mellowdaisy12, silverfern44 and merryzebra26 were the live invite-flow checks (mellowdaisy12 and merryzebra26 have test friends who joined).
const NOT_REAL_ROOMS = new Set<string>(["speedydaisy24", "speedyiris23", "dandypebble86", "goldenbadger81", "mellowdaisy12", "silverfern44", "merryzebra26", "tester1", "cosmicyarrow60", "mossyraven11", "tidydune93", "merrybadger83", "merrycomet27"]);
const INVITE_GOAL_SINCE = Date.parse("2026-11-27T03:56:00Z");
async function inviteJoinCount(): Promise<number> {
  let n = 0;
  const ids: string[] = [];
  for (const id of await listRoomIds()) {
    let st: any; try { st = await loadState(id); } catch { continue; }
    if (!st || st.origin === "friend" || !st.createdAt || Date.parse(st.createdAt) < INVITE_GOAL_SINCE) continue;
    const ps = (["mark", "nikita"] as const).map((k) => st.people && st.people[k]).filter((p: any) => p && p.confirmed);
    if (ps.length < 2) continue;
    // Any name starting with "test" (Test, Tester2, Test68, tester...) is one of Mark's checks.
    if (ps.some((p: any) => /^(test|reviewer\b)/i.test(String(p.name || "").trim()))) continue;
    // Not real people: speedydaisy24 is Google Play's app reviewer ("Alex",
    // Mountain View), who joined their own invite on the same phone.
    if (NOT_REAL_ROOMS.has(id)) continue;
    // Only rooms where the second person really came in through an invite
    // (marked on join from now on; earlier rooms: the inviter made an invite).
    const f = st.funnel || {};
    if (!st.joinedByInvite && !(f.invite_link_made || f.invite_shared || f.invite_sent)) continue;
    n++;
    ids.push(id);
  }
  console.log("[invite-goal] " + n + " of " + INVITE_GOAL + ": " + ids.join(", "));
  return n;
}
async function slackDailySummary(): Promise<void> {
  try {
    if (!Bun.env.SLACK_SUMMARY_WEBHOOK_URL) return;
    const now = new Date();
    if (localHour("America/Los_Angeles") !== 8) return;
    const today = pacificDay(now);
    if (await slackSummaryDone(today)) return;
    await slackSummaryDone(today, true);
    const y = pacificDay(new Date(now.getTime() - 24 * 3600 * 1000));
    const c = await slackCounts(y);
    const shift = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
    let d2 = 0, d2Back = 0, d7 = 0, d7Back = 0;
    for (const id of await listRoomIds()) {
      let st: any; try { st = await loadState(id); } catch { continue; }
      const days = Object.keys(st.answers || {}).sort();
      const both = days.filter((d) => { const a = st.answers[d]; return a && a.mark && a.mark.text && a.nikita && a.nikita.text; });
      if (!both.length) continue;
      const first = both[0];
      const answeredOn = (d: string) => { const a = st.answers[d]; return !!(a && ((a.mark && a.mark.text) || (a.nikita && a.nikita.text))); };
      if (first === shift(y, -1)) { d2++; if (answeredOn(y)) d2Back++; }
      if (first === shift(y, -6)) { d7++; if (answeredOn(y)) d7Back++; }
    }
    const n = (k: string) => c[k] || 0;
    const lines = [
      ":sunrise: Nearune yesterday (" + y + ", Pacific)",
      "1. Landing page views: " + n("LANDING"),
      "2. Store taps: " + n("STORETAP"),
      "3. Downloads (first app open): " + n("DOWNLOAD"),
      "4. Sign-ups: " + n("SIGNUP"),
      "5. Invites sent: " + n("INVITE"),
      "6. Invites opened: " + n("OPENED"),
      "7. Joined from an invite: " + n("JOINED"),
      "8. Both answered for the first time: " + n("BOTH"),
      "Matched (Get matched): " + n("MATCHED"),
      "Came back on day 2: " + (d2 ? d2Back + " of " + d2 + " rooms" : "no rooms to check"),
      "Came back on day 7: " + (d7 ? d7Back + " of " + d7 + " rooms" : "no rooms to check"),
      ":dart: Invite joins since the fix: " + (await inviteJoinCount()) + " of " + INVITE_GOAL + " (marketing blitz goal)",
    ];
    slackFunnel("SUMMARY", lines.join("\n"));
  } catch (err) {
    console.error("[slack-summary] failed", err);
  }
}
setInterval(slackDailySummary, 10 * 60 * 1000);

function roomSignedUp(roomId: string): void {
  loadState(roomId).then((st: any) => {
    const ppl = (st && st.people) || {};
    const list = (["mark", "nikita"] as const).map((k) => ppl[k]).filter(Boolean).sort((a: any, b: any) => String(b.joinedAt || "").localeCompare(String(a.joinedAt || "")));
    const p: any = list[0];
    if (!p) return;
    slackFunnel("SIGNUP", ":tada: New sign-up: " + String(p.name || "Someone") + (p.location ? " (" + p.location + ")" : "") + " · room " + roomId + (st.createdVia ? " · " + st.createdVia : "") + " · " + nowPT());
  }).catch(() => {});
  numberRooms().catch(() => {});
  regToday.day = "";
  roomsCreatedToday().then((n) => notifyRoomMilestone(n)).catch(() => {});
}

// ---- Approximate city from the internet connection ----------------------
const ipCityCache = new Map<string, { at: number; label: string; lat?: number; lon?: number; org?: string; cc?: string }>();
// Meta's own computers (Facebook/Instagram link previews and safety checks)
// open nearune.ai links whenever one is posted. They come from Meta's network
// (AS32934) or announce themselves as crawlers; landing stats skip them.
async function isCrawlerVisit(req: Request, ip: string): Promise<boolean> {
  const ua = req.headers.get("user-agent") || "";
  if (/facebookexternalhit|facebot|meta-external|facebookcatalog|bot\b|crawler|spider|headless|preview|scan/i.test(ua)) return true;
  await approxCity(ip).catch(() => "");
  const org = (ipCityCache.get(ip) || {}).org || "";
  return /AS32934|facebook|meta platforms/i.test(org);
}
async function approxCity(ip: string): Promise<string> {
  if (!ip || ip === "unknown" || /^(127\.|10\.|192\.168\.|::1)/.test(ip)) return "";
  const hit = ipCityCache.get(ip);
  if (hit && Date.now() - hit.at < 60 * 60 * 1000) return hit.label;
  let label = "";
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 3000);
    const res = await fetch("https://ipapi.co/" + encodeURIComponent(ip) + "/json/", { signal: ctl.signal, headers: { "user-agent": "nearune.ai" } });
    clearTimeout(timer);
    if (res.ok) {
      const d: any = await res.json();
      const city = String(d.city || "").trim();
      if (city && !d.error) {
        label = d.country_code === "US" && d.region_code ? city + ", " + d.region_code : city + (d.country_name ? ", " + d.country_name : "");
      }
      const org = String(d.asn || "") + " " + String(d.org || "");
      if (!d.error && typeof d.latitude === "number" && typeof d.longitude === "number") {
        ipCityCache.set(ip, { at: Date.now(), label, lat: d.latitude, lon: d.longitude, org, cc: String(d.country_code || "").toUpperCase() });
        return label;
      }
    }
  } catch {}
  ipCityCache.set(ip, { at: Date.now(), label });
  return label;
}

// Country (two letters) of a connection, from the same lookup as approxCity.
// The invite tests set NEARUNE_TEST_GEO=1 and pass the country in a header.
async function approxCountry(ip: string, req?: Request): Promise<string> {
  if (Bun.env.NEARUNE_TEST_GEO === "1" && req) {
    const t = (req.headers.get("x-test-country") || "").toUpperCase();
    if (/^[A-Z]{2}$/.test(t)) return t;
  }
  await approxCity(ip).catch(() => "");
  return (ipCityCache.get(ip) || {}).cc || "";
}

// "Are you joining Estebab's room?" (Mark, Dec 9). Each invite held for a
// network also keeps an id, the inviter's first name and the country of the
// connection that tapped it, so a new install whose network doesn't match can
// still be asked about the one invite tapped in its country recently.
function noteDeferredDetails(dk: string, ip: string, req: Request, dest: string): void {
  const e0: any = deferredInvites.get(dk);
  if (!e0 || e0.dest !== dest) return;
  if (!e0.id) e0.id = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
  const m = dest.match(/^\/r\/([a-z0-9]+)\/\?(invite|viewer)=(mark|nikita)/);
  Promise.all([approxCountry(ip, req).catch(() => ""), m ? loadState(m[1]).catch(() => null) : Promise.resolve(null)]).then(([cc, st]: any[]) => {
    const e: any = deferredInvites.get(dk);
    if (!e || e.dest !== dest) return;
    let inviter = "";
    if (st && m) {
      const ik = m[3] === "mark" ? "nikita" : "mark";
      inviter = String(((st.people || {})[ik] || {}).name || "").trim();
    }
    e.cc = cc || ""; e.inviter = inviter;
    saveDeferredSoon();
  }).catch(() => {});
}

// Far-from-their-city flag (Mark, Nov 27). At sign-up, compare the city a
// person typed with where their internet connection appears to be, and post
// to Slack only when the two are far apart. Nothing is stored: not the IP,
// not the connection's location, not the distance. VPNs, mobile carriers and
// iCloud Private Relay can be hundreds of km off, so it's a hint, not proof.
const FAR_KM = 300;
function kmBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(x)));
}
// Where each person's connection looks to be (Mark, Nov 27-28). When someone
// already signed up opens their room, look up their connection's approximate
// city at most every 6 hours and keep the latest on their profile (seenFrom,
// plus homeSeenAt when it was near their own city) for the admin page. Never
// sent to either phone. Slack gets a traveling note only when they are far
// from home now AND have been seen near home before; someone who has never
// been seen near their city isn't "traveling" (the sign-up note covers them).
const travelSeen = new Map<string, number>();
function checkTraveling(ip: string, room: string, who: string, person: any): void {
  if (!person || !person.confirmed || !person.location) return;
  const key = room + ":" + who;
  const last = travelSeen.get(key) || (person.seenFrom && Date.parse(person.seenFrom.at)) || 0;
  if (Date.now() - last < 6 * 60 * 60 * 1000) return;
  travelSeen.set(key, Date.now());
  (async () => {
    const label = await approxCity(ip);
    const hit = ipCityCache.get(ip);
    if (!hit || typeof hit.lat !== "number" || typeof hit.lon !== "number") return;
    const c = await resolveCoords(person.location);
    if (!c) return;
    const km = kmBetween({ lat: hit.lat, lon: hit.lon! }, c);
    const rounded = km >= 1000 ? Math.round(km / 100) * 100 : Math.round(km / 10) * 10;
    const near = label || "unknown";
    const now = new Date().toISOString();
    const prevNear = person.seenFrom ? person.seenFrom.near : "";
    const prevFar = !!(person.seenFrom && person.seenFrom.km >= FAR_KM);
    const homeBefore = !!person.homeSeenAt;
    await saveState(room, (s) => {
      const p: any = s.people && (s.people as any)[who];
      if (!p) return;
      p.seenFrom = { near, km: Math.round(km), at: now };
      if (km < FAR_KM) p.homeSeenAt = now;
    });
    if (km < FAR_KM || !homeBefore) return;
    if (prevFar && prevNear === near) return; // same trip, already noted
    slackPost(":airplane: " + String(person.name || "Someone") + " looks to be traveling: opened Nearune from near " + near + ", about " + rounded.toLocaleString("en-US") + " km from " + person.location + " (seen near home before). Room " + room + ". (Could also be a VPN.)", "traveling");
  })().catch(() => {});
}
function flagIfFar(ip: string, typed: string, name: string, room: string, how: string): void {
  (async () => {
    const label = await approxCity(ip);
    const hit = ipCityCache.get(ip);
    if (!hit || typeof hit.lat !== "number" || typeof hit.lon !== "number") return;
    const c = await resolveCoords(typed);
    if (!c) return;
    const km = kmBetween({ lat: hit.lat, lon: hit.lon! }, c);
    if (km < FAR_KM) return;
    const rounded = km >= 1000 ? Math.round(km / 100) * 100 : Math.round(km / 10) * 10;
    slackPost(":round_pushpin: " + (name || "Someone") + " " + how + " as \"" + typed + "\", but their connection looks about " + rounded.toLocaleString("en-US") + " km away" + (label ? " (near " + label + ")" : "") + (room ? ". Room " + room : "") + ". Could be traveling, a VPN or a mobile carrier.", "far-signup");
  })().catch(() => {});
}
