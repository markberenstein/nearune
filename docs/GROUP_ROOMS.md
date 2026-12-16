# Vicini (working name "Nearune Circle") — group rooms (3–6 people) — build spec

**Standalone app** (Mark, Dec 14): group rooms ship as their own app,
**Vicini**, built on Nearune's engine (same server, same code for
questions, translation, weather, local stories, notifications, puzzle, voice).
Nearune itself stays one-to-one and unchanged.

- App: own name, icon, App Store / Google Play listings, screenshots and
  privacy details. iOS bundle and Android package `ai.nearune.vicini`
  (same family as Alba's `ai.nearune.alba`).
- Native app like Alba (Mark, Dec 14): Expo / React Native, its own repo
  (`C:\Users\markb\vicini`), its own EAS project and builds. It talks to
  Nearune's server through `/circle/api/*` (src/circle.ts); screen changes
  ship as free over-the-air `eas update`s, native changes need a build.
- Linking to Nearune, the Alba way: a 6-letter code connects a person's
  Nearune room so their full Nearune card shows in the group carousel.
- Web: `nearune.ai/vicini` (also `/circle`) works in a browser too; group invite links open
  the Vicini app (store links if not installed), like Nearune's invites.
- Two-person Nearune rooms are never shown in Vicini, and group rooms never
  in Nearune. One person can use both apps.
- Paid builds and store reviews happen once, at the end of Stage 1
  (pre-flight list first, per CLAUDE.md).

Decided by Mark, Dec 14, 2026. Build in the stages below; each stage is pushed,
tested on a local copy with 3–6 simulated phones (screenshots), and confirmed
live before the next one starts. Follow CLAUDE.md for delivery and checks.

## Rules (Mark's decisions)
- **Full group rooms**: every feature works for 3+ people (not a "lite" version).
- **Size**: up to **6** people per group room.
- **A day counts** (streak, puzzle piece, "day complete") only when **everyone
  in the group has answered**.
- **Notifications**: **one summary nudge**, not one per answer: "Your turn:
  3 of 5 have answered" (once a day to those who haven't answered), plus one
  "Everyone's in" when the last person answers.
- **Make a friend stays one-to-one.** Groups are only for people who know each other.
- **Group types** (Mark, Dec 14): starting a group asks what kind it is:
  **Friends**, **Family** or **Thruple**. The type picks the daily question
  pool (Friends uses Nearune's friend questions, Family the family ones,
  Thruple the partner/significant-other ones) and is shown on the group's
  header and tile. **A Thruple holds exactly up to 3 people** (Friends and
  Family up to 6). The type is set once by the creator; stored as
  `State.groupType: "friends" | "family" | "thruple"`.
- Two-person rooms must behave **exactly** as today. Nothing changes for them.
- Hidden behind Railway variable `GROUP_ROOMS` (off / `test` = only rooms in
  `GROUP_ROOMS_TEST` / `on`). Off by default; `/circle` shows a "coming soon"
  page while off.

## Data model
- `PersonKey` today is `"mark" | "nikita"` (src/types.ts). Extend to
  `"mark" | "nikita" | "p3" | "p4" | "p5" | "p6"`. Existing rooms keep using
  only mark/nikita, so no data migration.
- `State.kind?: "group"` marks a group room; `State.maxPeople` (default 2, group 6).
- `State.createdBy: PersonKey` (the group's creator; can remove members).
- `answers[day][key]`, `pushSubs[key]`, `people[key]`, `pendingInvite` already
  keyed by PersonKey, so they extend naturally.
- Group invite: one shared `groupInvite { token, at }`, usable by anyone
  until the room is full or it expires (5 days, `INVITE_TTL_MS`). Each join
  takes the next free slot (p3…p6, or nikita if empty).

## Helpers to add (src/util.ts) and use everywhere instead of the pair logic
- `membersOf(state): PersonKey[]` = registered, confirmed people.
- `othersOf(state, k): PersonKey[]` replaces `otherKey(k)` / `otherKeyOf(k)`.
- `isDayComplete`: every member answered (two-person result unchanged).
- `unansweredCount`: count over `membersOf`.
- `isSoloRoom`: exactly one member.

## Areas to convert (≈330 spots, ≈140 functions)
Counts from grep for `nikita|otherKey|"mark"|PersonKey` on Dec 14, 2026:
server.ts 126 (30 functions), page.ts 133 (77), friend.ts 39 (15, Make a
friend, stays two-person, only needs to ignore groups), stats.ts 11,
home-page.ts 10, util.ts 9, qa.ts 3.

| Area | Group behavior |
|---|---|
| Home | Vicini app home (`/circle`): your groups (tiles) and "Start a group". Nearune's own Home doesn't change. |
| Sign-up | Same as now; group name optional. Creator picks the group type (Friends, Family, Thruple) before inviting. |
| Invite | One group link (store links on phones, /j/ in browser). Joins fill free slots until 6. Invite screen shows "2 of 6 joined" and the same send buttons (WhatsApp, Email, Text, More). |
| Join | Joiner takes next free slot. If full (6, or 3 for a Thruple): friendly "This group is full" page. |
| Answer and reveal | You see everyone's answers after you answer. Unanswered members show "hasn't answered yet". |
| Day complete and streak | Everyone answered. |
| Member cards | **Carousel** (Mark, Dec 14): each member has their own full Nearune card (the same "X's world right now" card two-person rooms have: live sky, local time, weather, local story, song for today, their photo/link). Members **swipe left and right** through everyone's cards, with dots underneath (one per member) and a row of names/initials across the top to jump straight to someone. It opens on the next member who hasn't been seen today; your own card is last. Each card shows whether that member has answered today. Works with swipe on phones, arrows and keyboard on computers. |
| Notifications | Summary nudge and "Everyone's in" as above; daily reminders same as now per member; icon badge counts unanswered members. |
| Puzzle | Each round the app picks at random who loads the picture, never whoever loaded the last one; nobody volunteers (Mark, Dec 15). Pieces unlock on complete days (everyone answered); everyone but the loader guesses. |
| Never Have I Ever | Everyone answers; reveal after you answer; group tally. |
| Voice | Each member can record; 🔊 for each member's answers. |
| Comments | Per answer, any member. |
| Photo of the day (Local tab) | **Rotating invitation** (Mark, Dec 14): each day one member, in turn, is invited to post a picture on the Local tab ("It's your turn to show the group your day"). One gentle notification in their morning; the turn moves to the next member the next day, whether or not they posted. Everyone else can still post any time. The Local tab shows whose turn it is today and who's next. |
| Leave and remove | Any member can leave; creator can remove a member; room continues while ≥2 members; creator leaving passes creator to the longest member. |
| Admin, Slack, join goal | Rooms list shows "Group (n/6)"; Slack alerts name the group. Group joins do **not** count toward Nearune's join (blitz) goal (Mark, Dec 15). |
| QA | Daily check renders a test group room with 3 and 6 members (contrast, layout at phone width, no script errors). |

## Stages
1. **Core** (web first at `nearune.ai/circle`, then the app shell and store
   listings): types and helpers, `GROUP_ROOMS` switch, Start a group, group
   invite and join (fill until 6, full page), answers and reveal for all,
   member cards (name, city, time, weather), leave and remove.
   Done when: 4 simulated phones create, invite, join, answer and see each
   other; two-person rooms pass the existing end-to-end tests unchanged.
2. **Day and notifications**: everyone-answered day and streak, summary nudge,
   "Everyone's in", badges, admin, Slack, join goal.
3. **Puzzle** for groups.
4. **Never Have I Ever, voice, comments** for groups, and the **rotating photo invitation** on the Local tab.
5. **Local story and song for every member**, QA checks; then `GROUP_ROOMS=on`.

## Not changing
Nearune's own app, Make a friend, the two-person invite flow, privacy rules
(no new personal data).
