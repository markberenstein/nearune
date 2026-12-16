// Nearune — shared types.

export type PersonKey = "mark" | "nikita";
// Internal slot names only — every room has two of these slots, and each
// room's registration flow assigns the real display name/location/language
// per slot. They don't imply the room's actual people are named Mark/Nikita.

export type Answer = { text: string; at: string; editedAt?: string };
export type Comment = { who: PersonKey; text: string; at: string };
// tz is captured automatically from the registering browser (IANA zone,
// e.g. "Asia/Bangkok") — not typed by hand, since free-text "location"
// (city name) isn't reliably mappable to a timezone.
// emailHash: a one-way keyed hash of the email used to register (see
// util.ts hashEmail) — kept so a room deletion can also clean up that
// person's entry in the recovery index. The actual address is never stored.
// voiceId: the cloned-voice id from whichever provider is behind
// voice.ts's synthesizeSpeech() (ElevenLabs today) — server-only, like
// puzzleAnswer. forClient() strips it before sending state to a browser and
// replaces it with the boolean hasVoice, so the client (and anyone
// inspecting network traffic) only ever learns "yes/no", never an id that
// could be replayed directly against the provider.
// travelLocation/travelTz/travelFrom/travelUntil/travelShowEarly: an
// optional temporary override of WHERE this person is shown as being —
// their weather, local-lore line, AND clock (see util.ts's
// effectiveLocation/effectiveTz/isTraveling), nothing else. Their real
// `location`, `tz` and everything tied to it (the daily rollover, their
// registered city) stay exactly as registered; travel only changes what
// city/timezone feeds their partner's "what's it like where they are"
// widgets and clock.
// - travelTz is resolved automatically from travelLocation the same way
//   registration resolves tz from location (see geo.ts) — never typed by
//   hand.
// - travelFrom/travelUntil are optional date keys (YYYY-MM-DD, same format
//   as todayKeyPT) letting travel be scheduled ahead of time rather than
//   starting the moment it's saved: before travelFrom, nothing changes yet;
//   once travelUntil has passed, effectiveLocation/effectiveTz revert to
//   `location`/`tz` on their own. No travelFrom means it's active
//   immediately; no travelUntil means it stays set until cleared.
// - travelShowEarly opts into showing the travel override starting
//   TRAVEL_EARLY_DAYS days before travelFrom instead of exactly on it, so a
//   partner gets a few days' heads-up. Only meaningful alongside a future
//   travelFrom.
export type PersonProfile = {
  name: string;
  location: string;
  language: string;
  // Buttons and labels: "own" (their language only, the default), "en"
  // (English only) or "both" (their language with English after it).
  uiLang?: "own" | "en" | "both";
  // Where their connection last looked to be (Mark, Nov 28), for the admin
  // page only, never sent to either phone: the approximate city, how far
  // that is from their own city, and when. homeSeenAt is the last time it
  // was near their own city; "traveling" means far now but seen home before.
  seenFrom?: { near: string; km: number; at: string };
  homeSeenAt?: string;
  tz?: string;
  confirmed: boolean;
  emailHash?: string;
  // false while an email sign-up hasn't clicked its confirm link yet.
  // They can use the app right away (confirmed: true); only sending an
  // invite BY EMAIL waits for this. Missing = verified (older records).
  emailVerified?: boolean;
  // Instagram username (no "@"), set when this person signed up with a
  // handle instead of an email, shown to their partner as a tappable link.
  // UNVERIFIED — anyone can type any handle, so it's only ever a label,
  // never proof of identity (a handle sign-up has no email, hence no email
  // recovery either).
  instagram?: string;
  voiceId?: string;
  hasVoice?: boolean;
  // When this person last recorded their voice (the partner's 🔊 pulses
  // until they've played it once).
  voiceAt?: string;
  // ISO timestamp of the last photo this person shared (see storage.ts's
  // photoKey) — absence means they haven't shared one. Doubles as a
  // cache-busting value for the image URL (GET /api/photo?who=...&v=...),
  // same idea as hasVoice but a timestamp instead of a boolean since the
  // client needs it to know when to refetch a replaced photo.
  photoAt?: string;
  // ISO time this person finished sign-up (first time only). For the
  // invited person this is when the invite was accepted. Missing on people
  // who signed up before Nov 22, 2026.
  joinedAt?: string;
  // Optional short comment the sharer wrote under their photo.
  photoCaption?: string;
  // Set when the shared item is a video (stored at storage.ts's videoKey;
  // the photo slot then holds its still frame, used as the thumbnail).
  photoKind?: "video";
  videoType?: string;
  // Bumped when the server finishes converting the video to a format
  // every phone plays (H.264 MP4); part of the video URL so phones fetch
  // the converted file.
  videoV?: number;
  // A shared link (one per person, replaced each time), with an optional
  // comment. Shown on the Local Feel tab.
  linkUrl?: string;
  linkNote?: string;
  linkAt?: string;
  travelLocation?: string;
  travelTz?: string;
  travelFrom?: string;
  travelUntil?: string;
  travelShowEarly?: boolean;
  // Language to use while the trip is on (from travelFrom to travelUntil).
  // Empty = keep their home language. Cleared with "Back home".
  travelLanguage?: string;
  // Ticked "I'm in the military": this person's clock is shown in 24-hour
  // military time (e.g. 1930) to everyone in the room.
  military?: boolean;
};

// A browser's Web Push subscription (from the PushSubscription object) —
// endpoint + keys needed to encrypt and deliver a push to that browser.
// Existing records predate the `kind` tag (they're all Web Push, from
// before the native app existed) — treat a missing `kind` as "web".
export type WebPushSubscriptionRecord = { kind?: "web"; endpoint: string; keys: { p256dh: string; auth: string } };
// A device token from the native iOS app (Capacitor's PushNotifications
// plugin), delivered via Apple Push Notification service instead.
// app: "vicini" = a phone with the Vicini app (src/circle-notify.ts); missing = Nearune.
export type ApnsSubscriptionRecord = { kind: "apns"; token: string; app?: "vicini" };
// A device token from the native Android app, delivered via Firebase Cloud Messaging.
export type FcmSubscriptionRecord = { kind: "fcm"; token: string; app?: "vicini" };
export type PushSubscriptionRecord = WebPushSubscriptionRecord | ApnsSubscriptionRecord | FcmSubscriptionRecord;

// How the two people in a room relate to each other — set once, by whoever
// registers first, and shared by the room rather than tracked per-person
// (it describes the pair, not either individual). Picks which of page.ts's
// three QUESTIONS pools the daily question is drawn from. A room with no
// relationship set (every room created before this field existed, which
// includes the legacy main room) defaults to "significant_other" — see
// questionPoolFor() in page.ts — so existing rooms keep exactly the
// questions they've always gotten. "its_complicated" also uses the
// significant_other pool (same questionPoolFor() default branch) — it's
// offered as its own label so people aren't forced into "family"/"friend"
// when neither fits, but the questions are the significant-other ones.
export type RelationshipType = "significant_other" | "family" | "friend" | "its_complicated";

export type State = {
  version: number;
  // ISO timestamp set once, when the room is first created — only present on
  // rooms created after this field was added; older rooms show as unknown in
  // the admin view rather than guessing a date.
  createdAt?: string;
  // Coarse, non-identifying hint about where the room was created (device
  // type, app vs web, browser language) — no IP address. Shown in the logs.
  createdVia?: string;
  // First time each sign-up step was reached in this room (step -> ISO time).
  // Anonymous drop-off tracking — no personal data; see /api/funnel.
  funnel?: Record<string, string>;
  relationship?: RelationshipType;
  // The room name the first person typed, in any language (shown as the
  // room's title). The room code/link is built separately from a-z/0-9.
  roomName?: string;
  // A newer, friendlier room code set by the admin. The original code keeps
  // working (it is the stored id); this is only what the app displays.
  roomCode?: string;
  answers: Record<string, Partial<Record<PersonKey, Answer>>>;
  status: Partial<Record<PersonKey, { text: string; at: string }>>;
  comments: Record<string, Comment[]>;
  people?: Partial<Record<PersonKey, PersonProfile>>;
  // Each person's "song for today" from Alba (see themesong.ts): one per local
  // day, so both people see the same song. history holds the last few titles
  // (server only) so Alba doesn't repeat itself.
  themeSongs?: Partial<Record<PersonKey, ThemeSong>>;
  /** Each person's link to their own Alba app (see albalink.ts). Server only. */
  vicini?: { gid: string; by: PersonKey; at: string; mids: Partial<Record<PersonKey, string>> }; // group started from this room (src/vicini-link.ts)
  albaLinks?: Partial<Record<PersonKey, { code?: string; codeAt?: string; secretHash?: string; linkedAt?: string; lastSongDay?: string }>>;
  // email is kept ONLY while the sign-up is unconfirmed (so the admin can send
  // a reminder); it is deleted with the whole entry when they confirm, and
  // stripped after 7 days. reminders/remindedAt cap how often we nudge.
  pendingConfirm?: Partial<Record<PersonKey, { token: string; at: string; email?: string; reminders?: number; remindedAt?: string }>>;
  pendingInvite?: Partial<Record<PersonKey, { token: string; at: string; instagram?: string; link?: boolean; q?: string; qKey?: string; lang?: string; openedAt?: string }>>;
  // Server-computed on every response (never persisted, see forClient) —
  // the Instagram handle an invite was addressed to, if it went to a handle
  // rather than an email.
  pendingInviteHandle?: Partial<Record<PersonKey, string>>;
  // true when the invite was made as a plain link to send by text/WhatsApp/etc.
  pendingInviteLink?: Partial<Record<PersonKey, boolean>>;
  // Server-computed on every response (not persisted) — ISO time each
  // pending invite was sent, for the "still waiting" nudge.
  pendingInviteAt?: Partial<Record<PersonKey, string>>;
  /** When someone first opened each waiting invite (client view only). */
  pendingInviteOpenedAt?: Partial<Record<PersonKey, string>>;
  // ISO time the inviter was last sent the "still waiting" push (persisted).
  inviteNudgeAt?: string;
  // ISO time the administrator last sent the inviter a reminder from the
  // admin Home page (persisted; limits it to once every 20 hours).
  adminInviteRemindAt?: string;
  // How many "still waiting" pushes the inviter has had for the current
  // invite link (capped at 3), and which link (token) that count is for.
  inviteNudgeCount?: number;
  inviteNudgeToken?: string;
  inviteHourNudgeToken?: string;
  // Permanent room number for the admin page (#1, #2, ...), given once the
  // first person signs up and never changed (see numberRooms in server.ts).
  roomNo?: number;
  // Safety tools (App Store requirement for user-shared content):
  // blocked[x] = true means person x has hidden their partner's content from
  // their own screen. reports is a server-side log for the app owner and is
  // never sent to browsers (see forClient).
  blocked?: Partial<Record<PersonKey, boolean>>;
  reports?: { by: PersonKey; about: PersonKey; kind: string; reason?: string; note?: string; at: string }[];
  // "Never Have I Ever" tab: one shared phrase per round. votes holds each
  // person's answer ("never" = never have I, "have" = I have) and is hidden
  // from the client until both have answered (see forClient). recent keeps
  // the last phrases so a new round never repeats one.
  // history = finished rounds (both answered), comments = per-round notes
  // keyed by round number; both only shown once a round is revealed.
  // Votes on tomorrow's question, keyed by that day: pick = 0..3 among the
  // next 4 scheduled questions (see voteChoices() in page.ts).
  qvotes?: Record<string, Partial<Record<PersonKey, { pick: number; at: string }>>>;
  nhie?: {
    round: number; text: string; votes: Partial<Record<PersonKey, "never" | "have">>; recent?: string[];
    history?: { round: number; text: string; votes: Partial<Record<PersonKey, "never" | "have">> }[];
    comments?: Record<string, { who: PersonKey; text: string; at: string }[]>;
  };
  // Rooms made by the "Make a friend" matcher. friendDevices holds anonymous
  // device ids per slot (server-only, stripped by forClient) so a report can
  // stop the same two devices being paired again. closed = the room has
  // ended (someone left/reported it, or the admin closed it); reported = at
  // least one person reported the other.
  origin?: "friend";
  friendDevices?: Partial<Record<PersonKey, string>>;
  closed?: boolean;
  closedBy?: PersonKey | "admin" | "no_show" | "no_match";
  // Make a friend: the room opens the moment someone taps it, with only
  // them in it, so they can answer today's question while we look. True
  // until their match joins (or the admin picks it up).
  friendWaiting?: boolean;
  // When a Make a friend match joined this room (ISO). Lets the room say when
  // its people can make another friend (one new friend at a time).
  friendMatchedAt?: string;
  // Make a friend -> Become friends (Mark, Nov 28): after 3 days of both
  // answering, either person can ask; when the other says yes, friendsAt is
  // set and photos, the photo puzzle and links turn on.
  friendRequest?: { by: PersonKey; at: string };
  friendsAt?: string;
  // Tokens of invite links that expired (kept so an old link can say so and
  // tell the inviter). Newest few only.
  expiredInvites?: Record<string, { who: PersonKey; at: string }>;
  // Tokens of invite links a friend joined with (Mark, Dec 10: a used link keeps
  // working forever and takes that person back into the room, e.g. after a
  // reinstall or a new phone). Server-only (forClient strips it).
  usedInvites?: Record<string, { who: PersonKey; at: string }>;
  reported?: boolean;
  // Text that tripped the vulgar/NSFW screen (server-only; admin sees the count).
  flags?: { at: string; who: string; kind: string; word: string; excerpt: string }[];
  puzzleCurrentId?: string;
  // Server-computed on every response (not persisted) — how many pieces of
  // the current picture are unlocked, including the streak speed-up.
  puzzleUnlocked?: number;
  puzzleAnswer?: string;
  // What the guesser is being asked, e.g. "Where was this taken?" — defaults
  // to that when whoever loaded the photo left it blank, but they can type
  // any question they like instead (not secret, unlike puzzleAnswer).
  puzzleQuestion?: string;
  puzzleSetBy?: PersonKey;
  puzzleRoundBase?: number; // legacy field, no longer written; kept for old snapshots
  puzzleRoundStartDate?: string; // date key (PT) this photo's round started
  puzzleBonusCredits?: number; // extra pieces granted by correct guesses on prior photos
  puzzleSolved?: boolean;
  puzzleSolvedCount?: number;
  puzzlePendingBonus?: boolean;
  puzzleLastGuessDate?: string;
  puzzleLastGuessBy?: PersonKey;
  puzzleLastGuessText?: string;
  puzzleLastGuessCorrect?: boolean;
  puzzleQueue?: { id: string; answer: string; question?: string }[];
  puzzleQueueBy?: PersonKey;
  puzzleQueueAt?: string;
  puzzleQueueTotal?: number;
  // Web Push subscriptions per person, and the last date key (PT) the
  // morning "new question" push was sent for, so the daily cron job never
  // double-sends if it fires more than once for the same day.
  pushSubs?: Partial<Record<PersonKey, PushSubscriptionRecord>>;
  // A one-time note from Nearune shown at the top of the room until dismissed on that phone (e.g. an apology).
  notice?: { id: string; title: string; body: string; at: string };
  // Question depth (Mark, Dec 1): each change starts on the room's next day,
  // so past days keep the questions they had. Default (no entries) is
  // "everyday", the room's normal set.
  depthChanges?: { from: string; level: "light" | "everyday" | "deep"; by: PersonKey; at: string }[];
  pushLastMorningKey?: string;
  // Morning reminder per person: the room-day last reminded, the answer day
  // it counted from, and how many reminders in a row since that answer.
  morningRemind?: Partial<Record<PersonKey, { day: string; since: string; count: number }>>;
};

export function isPerson(v: unknown): v is PersonKey {
  return v === "mark" || v === "nikita";
}

// One person's song for the day, picked by Alba (see themesong.ts).
export type ThemeSong = {
  day: string;
  title: string;
  artist: string;
  reason: string;
  lang: string;
  artworkUrl: string | null;
  previewUrl: string | null;
  appleMusicUrl: string | null;
  spotifyUrl: string | null;
  history: { title: string; artist: string }[];
  /** Set when a one-time ALBA_SONG_REFRESH round re-picked it. */
  refresh?: string;
  /** Sent by the person's own Alba app (picked on their phone with their day), not picked by Nearune. */
  fromAlba?: boolean;
};
