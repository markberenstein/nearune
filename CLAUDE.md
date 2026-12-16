# Nearune: read this first

Notes for any Claude session working on this repo. Keep it current: when
something here changes, update this file in the same commit.

## How Mark wants work done

1. **Restate the request in one line before building.** Build exactly what he asked,
   not a "safer" version of it. If something he asks for isn't possible (for example,
   images in a text message), say so up front and offer the closest real option.
2. **Test it the way he will see it**: every path a user can take, on the screen he
   uses (phone, dark mode, the share sheet into Gmail, WhatsApp, and so on). Show
   screenshots of what the other person receives. Say plainly what could not be
   checked (a real install, a real inbox, a chat preview card).
3. **Never call something done unless it is live and checked.** "Built" and "live" are
   different words.
4. **Check the code before answering how something works** (for example, push
   notifications are already translated; see `src/push.ts` `localize`).
5. **Delivery:** zip of only the changed files, put in `C:\Users\markb\Downloads`.
   Then one PowerShell block, starting with `cd C:\Users\markb\nearune`:
   `git pull`, `Expand-Archive`, `git status`, `git add <files>`, `git commit -m`,
   `git push`. State the expected file count and insertions/deletions, and give the
   line numbers changed.
6. End every set of steps with a **"Checked:"** line saying what was verified and
   what was assumed.
7. Before any app build or store submission, give a **pre-flight** list (what's open,
   limited or about to change) and ask whether to fold it in.
8. **Communications are drafts.** Never send email, Slack or messages for him; save
   drafts and tell him. User-facing pushes or alerts: show him the wording and the
   count first, and send only after he says "send".
9. Steps strictly in the order he does them. Forward-looking: give the best full
   solution up front, not a patch that gets replaced later.

## How it's built

- **Server:** Bun + TypeScript, `src/server.ts`. Pages are HTML strings with client JS
  inside `String.raw` templates: `src/page.ts` (room), `src/home-page.ts` (Rooms
  screen), `src/invite-page.ts` (/j/ invite page).
- **Hosting:** Railway project `885dc4ef-3864-4b9a-bbc7-179fce9ed20d`, service
  `same-sky-rooms` (`9003c841-a255-4701-8fe2-c9c9263606a2`), production env
  `980ecd7d-13de-4cb8-970a-8af24cf55adb`. Pushing to `main` deploys it automatically.
  The admin site is the separate `nearune-admin` service.
- **Storage:** S3 bucket, one `state.json` per room (`src/storage.ts`). After a restart
  the room cache is empty, so anything that reads every room is slow (~30 s). Never
  make a user's tap wait on a full room scan (see `roomsCreatedTodayQuick`).
- **Apps:** `ios-app/`, a Capacitor shell that loads https://nearune.ai. Screen changes
  ship with a push and need no app build. Only native changes (`AndroidManifest.xml`,
  iOS project, plugins) need a build. Builds run in Codemagic (`codemagic.yaml`);
  Android `.aab` files are uploaded to Play by hand. See `ios-app/ANDROID.md`.
- **Daily self-check:** `src/qa.ts` runs after each boot and logs `[qa] PASS/FAIL`. It
  checks color contrast, including light inline boxes, which must set their own dark
  text color.
- **Contrast rule (Dec 11, 2026):** every text/background pair must reach 4.5:1, including
  hardcoded button colors (no white text on light or bright fills such as #25D366; use
  dark #111833) and input placeholders (cream fields use the `cream-field` class, placeholder
  #6B5444). qa.ts section 1d checks inline hex pairs and the cream placeholder; add any new
  hardcoded color pair there if it is not a plain inline style.
- **Popups must scroll (Dec 11, 2026):** `.picker-overlay` is the scroller for every popup
  card (the invite card included). Never center a card in a fixed overlay without scrolling:
  a card taller than the screen is cut off top and bottom. After adding anything to a popup
  card, check it on a small phone screen (375x667): first and last items must be reachable.
  qa.ts section 1e fails if the overlay stops scrolling.
  The app redraws every few seconds: `renderApp` puts a scrolled popup back where it was
  (same heading only). The phone-size audit scrolls the invite card and waits through a redraw.
- **Phone-size audit (Dec 11, 2026):** `tests/invite-e2e/layout-audit.cjs` (run by `run.sh`
  after the journeys) walks every invite screen on small phone screens, light and dark, and
  fails on anything unreachable or under 4.5:1 (dimmed buttons and placeholders included; do
  not dim with opacity). `run.sh` needs Linux (bash, fuser): run it in a cloud session, not in
  Windows PowerShell. Never hand over an invite change with "tests not run".

## Checks before handing anything over

- Server build: `bun build src/server.ts --target=bun --outdir <tmp> --external @resvg/resvg-wasm`
- Page scripts: extract the `<script>` blocks from `buildPageHtml`, `buildHomePage` and
  `buildInvitePage`, then `node --check` each.
- **Invite and join journeys (required for any change to invites, joining, sign-up,
  the invite page, the home page or app links):** `bash tests/invite-e2e/run.sh`.
  It plays the inviter and the friend on every path (chat previews, iPhone and
  Android with and without the app, new network and paste, room code, computer,
  phone browser, expired and used links, city retry, same-house installs) on a
  throwaway local copy. All must pass. When a new path or bug turns up, add a
  journey for it in `suite.cjs` first.
- Local server: `PORT=xxxx bun src/server.ts` (local files, no network geocoding),
  driven with Playwright at phone sizes. To test Android-app behavior, add `; wv)` to
  the user agent. To test the iOS/Android app shell, inject `window.Capacitor`.

## Invites (as of Dec 8, 2026: app first)

- **Invite message** (WhatsApp, text, share sheet, copy): ends with
  "Get Nearune and it opens right into our spot:", followed by an `iPhone:` link
  `/a/<room>/<token>` and an `Android:` link `/g/<room>/<token>`. No page link.
- **/a/ and /g/** (`src/server.ts`): the invite is held for the visitor's network
  (deferred invite, 48 h), then the visitor goes to their phone's store. Chat preview
  robots get the personal invite card (Dec 9). Under Get Nearune are both store badges (each
  copies the invite first, like the button; logged as `step=store_tap` with the badge), then
  "Join here in your browser instead", which opens the room's own join form (logged as `step=browser_fallback_tap`). Inside the
  app, these links forward straight to the join screen. On Android an `intent://`
  opens the app if it's installed.
- **Email invite** (the "✉️ Email invite" button): Nearune sends the email itself, with
  today's question plus App Store and Google Play badges linking to /a/ and /g/.
  Sharing into Gmail is plain text and can't show badges.
- **/j/ page** (`src/invite-page.ts`): phones go straight on to their store; computers
  and `?web=1` see a badges-first page with "Or join in the browser".
- **App's first open** (`src/home-page.ts`): fetches `/api/deferred-invite` and goes to
  the room, carrying any answer typed on the invite page. Fallback: a "Paste your
  invite link" box (accepts /a/, /g/ and /j/ links).
- **Chat preview robots on /a/ and /g/** are sent to the /j/ page, so the chat shows the
  personal invite card (and the preview is logged). People who tap still go to the app or store.
- **Google Play's test robots** open the Android app from Mountain View, CA and make
  rooms and invite links. Leave them out of user counts.
- **Reminders to inviters:** `inviteSweep` (1 hour, days 1 and 2, then 12 hours before the
  link expires). Links last 5 days (`INVITE_TTL_MS`; was 3 until Dec 10). Invited
  friends can't be contacted directly; Nearune keeps no contact details for them.
- **Invite screen after sign-up** (Dec 12, `sendInviteStep` in `src/page.ts`): the link is made as
  soon as the room exists (before "who is it for"). Then: who it's for, one big "📨 Send invite"
  button (`invite-send-big`: share sheet with the written message; copies where there is no share
  sheet), the message shown above it, then WhatsApp, text, Copy link and Email invite, then
  "let them know it's coming", then an optional "answer today's question" (it no longer hides
  Send), then "No one in mind? Make a friend instead". The room's invite card uses the same big
  button and always offers Make a friend. Link-only asks (`via=link`) have their own limit,
  120 an hour per address; email and Instagram invites keep 10.
- **Share sheet closed without sending:** the "Didn't send it?" card has WhatsApp, text, Copy link
  (`invite-copy`), Email, and "⏰ Remind me tonight/tomorrow" (or "Send it later" without
  notifications, `invite-later`). Later or "Not now" closes the full-screen step for the rest of
  that visit (sessionStorage), so they land in the room. It used to come straight back.
- **After Send:** the room's invite card says "Not opened yet. Send it again?" with the link and
  every way to send, then "Opened, but not joined yet" once a person opens it (`step=seen`, kept as
  `pendingInvite.openedAt`). Each Send tap logs `[invite-share] result=completed|cancelled|opened|copied|failed`;
  "opened" (WhatsApp, text) doesn't prove it was sent. `[invite] via=link again`
  is only the room page loading, not a new link.
- **Universal links:** apple-app-site-association covers `/j/*`, `/a/*`, `/g/*`; the
  Android manifest has /a/ and /g/ from the next Android build on.

## Railway switches

- `BLOCKED_COUNTRIES`: comma list of country codes blocked at sign-up and join.
  Without the variable the default is `BT,IR,KP`.
- `INVITE_EASIER`: the one-time "your invite just got easier" push. Ended by itself at
  Dec 12, 2026 00:00 PT; the code does nothing now. Unset the variable.
- `INVITE_STUCK` + `INVITE_STUCK_ROOMS`: the one-time Dec 10 "We're sorry, that was our mistake"
  push, only to the rooms named in `INVITE_STUCK_ROOMS` (comma list), whose friend reached the store
  but never landed in the room. `dry` logs; `send` sends, once per room, 9 AM to 9 PM local time,
  while the friend still hasn't joined (also when the link has expired). Ends by itself after
  Dec 12, 2026; unset both then.
- `INVITE_SORRY`: the one-time Dec 11 'Sorry about the invite trouble' alert (wording approved by
  Mark) to every room still waiting on its second person: a note at the top of the room (with a
  "Send my invite" button) plus a push in the person's language, once per room, 9 AM to 9 PM local
  time, for 48 hours. `dry` logs the list; `send` sends. A room never gets both apology pushes within
  20 hours (`inviteSorryPushAt` / `inviteStuckSent`). The `?resend=1` card it opens says "Your invite
  hasn't gone out yet" when the invite never went out. Unset it after Dec 13, 2026.
- `ALBA_SONG_ROOMS`: rooms that get the Alba "song for today" card (`all` since Dec 10). Card is on
  the Local Feel tab in two-person rooms, inside "See what's happening in your city" in solo rooms.
  The line under the song mentions the person's city, holiday, trip and who they share the room with
  (no names) and is written in the reader's language.
- **Alba app link** (Dec 10, `src/albalink.ts`): under the song card, the viewer gets "Want a more
  personal song?" and one Alba-icon "Get Alba" button. It opens `https://alba.nearune.ai/c/<code>`:
  Alba opens to its connect screen if installed (universal/app link); otherwise the phone goes to its
  store and Alba's first open picks the code up (Play install referrer on Android, else Alba's server
  holds it 48 h for the network). After the tap the card shows the code as a backup ("Didn't connect?").
  The Alba app then calls `/api/alba/link` and sends each day's song to `/api/alba/song` (token
  `<room>.<who>.<secret>`, only a hash kept in `state.albaLinks`). The card says whether the partner
  has Alba connected; their song shows "Picked in Alba". Nearune doesn't pick for a linked person
  until noon their time, then falls back to its own pick. Codes: side file `alba-link-codes.json`
  (7 days). Needs Alba 1.3.0: until then only "Get Alba" (store) shows; Railway `ALBA_LINK=on`
  turns on the code link. On iPhone, Get Alba (and the Alba pill when there's no song) stays hidden
  until Railway `ALBA_IOS_LIVE=on`, set once Alba is approved in the App Store.
- `ALBA_SONG_REFRESH`: one-time re-pick of today's songs, `room:round` (`main` = the main room).
  Changing the round re-picks once. Set to `main:2` on Dec 10; safe to leave or unset.
- `REGISTRATIONS_PAUSED`: manual switch that stops new rooms. There is no daily room
  cap (removed Dec 9); `REGISTRATION_DAILY_CAP` is no longer read.

- **Vicini (group app) pass**, all unset by default, so nothing changes until set. Rules in
  `src/circle-billing.ts`, tests with `bun test tests/circle-pass`. `VICINI_BILLING=on` (only works
  with `VICINI_REVENUECAT_SECRET` set), `VICINI_REVENUECAT_WEBHOOK` (Authorization value),
  `VICINI_DUE_GROUPS` (group ids for testing and store review: already due, anyone can pay after the
  spin, a pass lasts 1 hour). Vicini's support, privacy and terms pages: `src/circle-legal.ts`.

- `VICINI_IN_ROOMS`: "Bring in more people", Powered by Vicini, in two-person rooms
  (`src/vicini-link.ts`, cards in `src/page.ts` next to `loadThemeSong`). On Today, "+ Add more people" under the
  two "world right now" buttons opens the card on Local Feel; the partner's Join card is on Today. Unset/off by default; `on`
  for all, or a comma list of room ids to test. Never in Make a friend rooms or before both joined.
  It makes a separate Vicini group; the room stays two people. Turn on once Vicini is live in both stores.
- `VICINI_DEMO_GROUPS` = `<group id>:<number of sample members>`, comma separated: store reviewers' demo
  groups. The sample members answer daily and play the game by themselves; a full one makes room for the
  next reviewer. They also share a drawn picture, set a puzzle with pieces open and answer Never Have I Ever
  (`src/circle-demo.ts`, pictures in `src/vicini-demo`); the reviewer always has the photo invitation, and the group never pauses. The Thruple game's rules are in `src/circle-game.ts`.
- **Vicini features** (from Dec 15, for app build 4): each lives in its own file, gets a `Ctx` (`src/circle-http.ts`) and is
  called from `src/circle.ts`. Local page `circle-local.ts`; photo, video, link, report and block `circle-media.ts` (files under
  `circle/<group>/` in storage, only sent to members, deleted when they leave); complete days and
  streak `circle-days.ts`; notifications, icon number and group Slack news `circle-notify.ts` (nudge at 6 PM each person's time,
  stops after 5 unanswered; pushes go out as `ai.nearune.vicini`, Android channel `vicini`). Puzzle `circle-puzzle.ts` (anyone adds, everyone but the uploader guesses once a day).
  Never Have I Ever `circle-nhie.ts` (Nearune's lists minus lines that say "you"), own voice `circle-voice.ts` (only ever reads what
  its owner wrote; deleted at ElevenLabs when they leave), comments `circle-comments.ts`, photo turns in `circle-days.ts`.
  Connect your Nearune `circle-connect.ts`: 6-letter code from the room (only while `VICINI_IN_ROOMS` is on), shows that person's own
  song and travel city, their photo only if they turn it on; kept in `vicini-connect.json`, the room's record never changes.
  Group joins never count toward the join goal. Tests: `bun test tests/circle-pass tests/circle-features`
  (simulated phones, outside services faked).
- `/start` (`src/vicini-start.ts`): where Vicini's "Want something just for two?" lands. Name and city
  travel after the `#`, so they never reach the server.

## Open items (update as they close)

- **Google Play:** appeal accepted Dec 8. Submit a new Android build (Codemagic, then
  Production, then 100% rollout, then Send for review). The build picks up the /a/ and
  /g/ manifest change.
- **Iraq:** Mark asked to unblock it on Dec 8, which means removing `IQ` from
  `BLOCKED_COUNTRIES` in Railway. Confirm it's done.
- **Invite-easier push:** ended Dec 12. Unset `INVITE_EASIER` in Railway.
- **Next Android build idea:** read the room from Google Play's install referrer
  (`utm_content=<room>.<token>` is already on the Play links), so installs land in the
  room even after a network change.
- **Japanese push wording:** one machine translation was off. Consider hand-checked
  wording for alerts that are important.
- **Blitz goal:** a marketing blitz once 12 invited people have joined from invites.
  Mark's own tests (Test… names, tester1, cosmicyarrow60, mossyraven11, tidydune93,
  merrybadger83, merrycomet27)
  and Sam (dandypebble86) don't count.
