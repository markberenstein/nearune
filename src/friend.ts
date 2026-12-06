// Nearune — "Make a friend" matcher. Pairs the next person who taps it with
// whoever has been waiting, and opens a fresh room for the two of them.
// Anonymous device ids only (no names, no contact details). The queue lives in
// one small side file so it survives restarts. Single server instance, same
// as the email index.

import { readSideFile, writeSideFile, createRoom, saveState, loadState, deleteRoom, listRoomIds } from "./storage";
import { fcmTokenAlive, sendPush } from "./push";

// Native app waiters can leave a push token so we can tell them the moment
// someone matches (the app may be closed by then).
type WaiterPush = { kind: "apns" | "fcm"; token: string };
// Name, city and language given when tapping Make a friend, so the room can be
// created with both people already signed up (no "Pending" step). Held only
// while waiting in line, then moved into the room.
export type FriendProfile = { name: string; location: string; language: string; tz?: string };
// roomId: the room opened for this person the moment they tapped Make a
// friend (they're "nikita" in it), so they can answer today's question while
// we look; their match joins that same room. notify: they turned on
// notifications in that room. Older entries have neither.
type Waiter = { ticket: string; device: string; at: number; seen: number; push?: WaiterPush; profile?: FriendProfile; roomId?: string; notify?: boolean };

// sub: the waiter's room subscription (any kind), or the match-alert token
// they left while waiting. who: the new friend's name and city, if known.
function notifyMatch(sub: any, roomId?: string, who?: { name?: string; location?: string }): void {
  if (!sub) return;
  const first = who && who.name ? String(who.name).split(" ")[0] : "";
  const city = who && who.location ? String(who.location).split(",")[0] : "";
  sendPush(sub.kind === "apns" || sub.kind === "fcm" ? ({ kind: sub.kind, token: sub.token } as any) : sub, {
    title: "You've been matched! 🎉",
    body: first ? first + (city ? " from " + city : "") + " just joined your room. Open Nearune to see today's question together." : "Open Nearune to meet your new friend.",
    badge: 1,
    tag: "friend-match",
    ...(roomId ? { url: "/r/" + roomId + "/" } : {}),
  })
    .then((r) => console.log("[friend] match push " + (r.ok ? "sent" : "failed") + " (" + (sub.kind || "web") + ")"))
    .catch(() => {});
}

// Opens the room for someone who just tapped Make a friend and has to wait:
// they're in it right away ("nikita"), signed up, and can answer today's
// question while we look. Their match joins this room (see makeMatch).
async function openWaitingRoom(device: string, profile: FriendProfile): Promise<string> {
  const roomId = await createRoom("", "friend-match");
  await saveState(roomId, (s) => {
    s.origin = "friend";
    s.relationship = "friend";
    s.friendWaiting = true;
    s.friendDevices = { nikita: device };
    s.people = { nikita: { ...profile, confirmed: true } } as any;
  });
  console.log("[friend] waiting room opened room=" + roomId);
  return roomId;
}

// Closes a waiting room nobody will join (the person stopped looking, or the
// wait ran out). Only while it's still waiting.
function closeWaitingRoom(roomId: string | undefined, by: "nikita" | "no_match"): void {
  if (!roomId) return;
  saveState(roomId, (s) => {
    if (!s.friendWaiting) return;
    delete s.friendWaiting;
    s.closed = true;
    s.closedBy = by as any;
  }).then(() => console.log("[friend] waiting room closed room=" + roomId + " by=" + by)).catch(() => {});
}
type Match = { roomId: string; token: string; at: number; who?: "mark" | "nikita"; ready?: boolean };
// met: devices already matched with each other, so someone with several
// Make a friend rooms isn't paired with the same person twice.
// last: each device's newest matched Make a friend room (one new friend at a
// time, Mark Dec 6): tapping Make a friend again sends them back to it until
// both people there have answered.
type LastRoom = { roomId: string; side: "mark" | "nikita"; at: number };
type Data = { queue: Waiter[]; matches: Record<string, Match>; blocks: Record<string, string[]>; met?: Record<string, string[]>; last?: Record<string, LastRoom> };

const KEY = "friend-queue.json";
const HOUR = 60 * 60 * 1000;
const LONG_WAIT = 24 * HOUR; // after this the waiting person is told we are still looking
const QUEUE_MAX_AGE = 30 * 24 * HOUR; // a waiting entry is only dropped after 30 days
// Pair with anyone who asked in the last 3 days (was 2 hours, which almost
// never overlapped with only a few new people a day). The waiter is told by
// push notification, or sees the match the next time they open the app.
const ACTIVE_WINDOW = 72 * HOUR;
const MATCH_KEEP = 72 * HOUR;

let data: Data | null = null;
let chain: Promise<unknown> = Promise.resolve();

function locked<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn);
  chain = run.catch(() => {});
  return run;
}

async function load(): Promise<Data> {
  if (data) return data;
  try {
    const raw = await readSideFile(KEY);
    const d = raw ? JSON.parse(raw) : {};
    data = { queue: d.queue || [], matches: d.matches || {}, blocks: d.blocks || {}, met: d.met || {}, ...(d.last ? { last: d.last } : {}) };
  } catch {
    data = { queue: [], matches: {}, blocks: {}, met: {} };
  }
  if (!data.last) backfillLast(data);
  return data;
}

async function save(): Promise<void> {
  if (data) await writeSideFile(KEY, JSON.stringify(data));
}

function prune(d: Data): void {
  const now = Date.now();
  for (const w of d.queue) if (now - w.at >= QUEUE_MAX_AGE) closeWaitingRoom(w.roomId, "no_match");
  d.queue = d.queue.filter((w) => now - w.at < QUEUE_MAX_AGE);
  for (const t of Object.keys(d.matches)) if (now - d.matches[t].at > MATCH_KEEP) delete d.matches[t];
}

function rand12(): string {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 12);
}

const QUEUE_LIMIT = 3;

async function handToAdmin(d: Data): Promise<void> {
  const w = d.queue.shift();
  if (!w) return;
  const roomId = w.roomId || (await createRoom("", "friend-match"));
  const tokWaiter = rand12();
  const tokAdmin = rand12();
  const at = new Date().toISOString();
  await saveState(roomId, (s) => {
    s.origin = "friend";
    s.relationship = "friend";
    delete s.friendWaiting;
    s.friendDevices = { nikita: w.device, mark: "admin" };
    s.pendingInvite = { mark: { token: tokAdmin, at, link: true } } as any;
    if (w.profile) { if (!s.people) s.people = {} as any; if (!(s.people as any).nikita) (s.people as any).nikita = { ...w.profile, confirmed: true }; }
    else (s.pendingInvite as any).nikita = { token: tokWaiter, at, link: true };
  });
  d.matches[w.ticket] = { roomId, token: tokWaiter, at: Date.now(), who: "nikita", ready: !!w.profile };
  // Their own room was already open, so there's nothing new to alert them about until the admin joins.
  if (!w.roomId) notifyMatch(w.push);
  console.log("[friend] queue over " + QUEUE_LIMIT + ": oldest requester handed to admin room=" + roomId);
}

export type JoinResult = { status: "waiting"; ticket: string; roomId?: string; who?: "nikita" } | { status: "busy"; roomId: string; who: "mark" | "nikita"; friend: string } | { status: "matched"; roomId: string; token: string; who: "mark" | "nikita"; ready: boolean; signedUp: number };

// Best waiting partner for `device`: asked within ACTIVE_WINDOW, not blocked,
// not met before. Prefers waiters we can notify right away, then whoever
// checked in most recently. Returns the queue index or -1.
function pickPartner(d: Data, device: string, now: number): number {
  const blocked = (a: string, b: string) => (d.blocks[a] || []).includes(b) || (d.blocks[b] || []).includes(a);
  const met = (a: string, b: string) => ((d.met || {})[a] || []).includes(b);
  const score = (x: Waiter) => (x.push || x.notify ? 1e15 : 0) + x.seen;
  let idx = -1;
  d.queue.forEach((w, i) => {
    if (w.device === device || now - w.seen >= ACTIVE_WINDOW || blocked(w.device, device) || met(w.device, device)) return;
    if (idx < 0 || score(w) > score(d.queue[idx])) idx = i;
  });
  return idx;
}

// Creates the friend room for a waiter (side "nikita") and a joiner (side
// "mark"), records the waiter's match and alerts them. Caller removes the
// waiter from the queue first and saves afterwards.
// joinerRoom: the joiner's own waiting room, if they had one (two people
// who were both waiting get paired later). What they'd already done there
// (answers, notifications) moves into the waiter's room, and theirs goes.
// alertJoiner: the joiner isn't the one looking at their phone right now
// (two waiters paired when one of them checked in), so the match alert goes
// to the joiner instead of the waiter.
async function makeMatch(d: Data, waiter: Waiter, device: string, profile: FriendProfile | undefined, now: number, joinerRoom?: string, joinerPush?: WaiterPush, alertJoiner?: boolean): Promise<{ roomId: string; tokJoiner: string }> {
  d.met = d.met || {};
  for (const [a, b] of [[waiter.device, device], [device, waiter.device]]) { const l = d.met[a] || (d.met[a] = []); if (!l.includes(b)) l.push(b); if (l.length > 200) l.splice(0, l.length - 200); }
  // The waiter's own room when they have one, so the answer they gave while
  // waiting is right there for their match.
  const roomId = waiter.roomId || (await createRoom("", "friend-match"));
  const tokWaiter = rand12();
  const tokJoiner = rand12();
  const at = new Date().toISOString();
  let moved: any = null;
  if (joinerRoom && joinerRoom !== roomId) {
    try { moved = await loadState(joinerRoom); } catch { moved = null; }
  }
  // Whoever gave their name, city and language is signed up right away;
  // anyone who didn't (an older app) joins through the "You're invited"
  // form instead. Neither is the host, so there's no race over who's first.
  const st = await saveState(roomId, (s) => {
    s.origin = "friend";
    s.relationship = "friend";
    delete s.friendWaiting;
    s.friendMatchedAt = new Date(now).toISOString();
    s.friendDevices = { nikita: waiter.device, mark: device };
    const inv: any = {};
    const ppl: any = s.people || {};
    if (waiter.profile) { if (!ppl.nikita) ppl.nikita = { ...waiter.profile, confirmed: true }; }
    else inv.nikita = { token: tokWaiter, at, link: true };
    if (profile) ppl.mark = { ...profile, confirmed: true };
    else inv.mark = { token: tokJoiner, at, link: true };
    s.people = ppl;
    s.pendingInvite = inv;
    // Waiters from before rooms opened right away only left a match-alert
    // token: keep it as their room notifications too, so they hear when their
    // match answers and when each day's question is up.
    if (waiter.push && !(s.pushSubs && s.pushSubs.nikita)) {
      if (!s.pushSubs) s.pushSubs = {};
      (s.pushSubs as any).nikita = { kind: waiter.push.kind, token: waiter.push.token };
    }
    if (!moved && joinerPush && !(s.pushSubs && (s.pushSubs as any).mark)) {
      if (!s.pushSubs) s.pushSubs = {};
      (s.pushSubs as any).mark = { kind: joinerPush.kind, token: joinerPush.token };
    }
    if (moved) {
      for (const day of Object.keys(moved.answers || {})) {
        const a = moved.answers[day] && moved.answers[day].nikita;
        if (!a || !a.text) continue;
        if (!s.answers) (s as any).answers = {};
        if (!s.answers[day]) s.answers[day] = {} as any;
        if (!(s.answers[day] as any).mark) (s.answers[day] as any).mark = a;
      }
      const ms = moved.pushSubs && moved.pushSubs.nikita;
      if (ms) { if (!s.pushSubs) s.pushSubs = {}; if (!(s.pushSubs as any).mark) (s.pushSubs as any).mark = ms; }
    }
  });
  if (moved) {
    await deleteRoom(joinerRoom!).catch(() => {});
    console.log("[friend] merged waiting room " + joinerRoom + " into room=" + roomId);
  }
  d.matches[waiter.ticket] = { roomId, token: tokWaiter, at: now, who: "nikita", ready: !!waiter.profile };
  d.last = d.last || {};
  d.last[waiter.device] = { roomId, side: "nikita", at: now };
  if (device !== "admin") d.last[device] = { roomId, side: "mark", at: now };
  if (alertJoiner) notifyMatch((st.pushSubs && (st.pushSubs as any).mark) || joinerPush, roomId, waiter.profile);
  else notifyMatch((st.pushSubs && (st.pushSubs as any).nikita) || waiter.push, roomId, profile);
  return { roomId, tokJoiner };
}

export function friendJoin(device: string, profile?: FriendProfile): Promise<JoinResult> {
  return locked(async () => {
    const d = await load();
    prune(d);
    const now = Date.now();
    const mine = d.queue.find((w) => w.device === device);
    if (mine) {
      mine.seen = now;
      if (profile && !mine.roomId) mine.profile = profile;
      // Put back in line after a match left (no room yet): open it now.
      if (!mine.roomId && mine.profile) mine.roomId = await openWaitingRoom(device, mine.profile);
      await save();
      return { status: "waiting", ticket: mine.ticket, ...(mine.roomId ? { roomId: mine.roomId, who: "nikita" } : {}) } as JoinResult;
    }
    // One new friend at a time: back to their last match until both answered.
    const gate = await friendGateFor(d, device);
    if (gate.busy) {
      console.log("[friend] one-at-a-time: sent back to room=" + gate.roomId);
      return { status: "busy", roomId: gate.roomId, who: gate.side, friend: gate.friend } as JoinResult;
    }
    // Skip waiters whose Android app is gone: their push token is dead (uninstalled), so a match with them was a room
    // with nobody on the other side and a "match" notification that never arrived. They're dropped from the line.
    let idx = pickPartner(d, device, now);
    for (let tries = 0; idx >= 0 && tries < 5; tries++) {
      const cand = d.queue[idx];
      if (!cand.push || cand.push.kind !== "fcm") break;
      const alive = await fcmTokenAlive(cand.push.token);
      if (alive !== false) break;
      console.log("[friend] dropped a waiter whose app is gone (push token dead), device=" + cand.device.slice(0, 6));
      d.queue.splice(idx, 1);
      idx = pickPartner(d, device, now);
    }
    if (idx < 0) {
      const ticket = rand12() + rand12();
      // Their room opens now, so they can answer today's question while we
      // look (older apps that send no name/city wait on the home screen).
      const roomId = profile ? await openWaitingRoom(device, profile) : undefined;
      d.queue.push({ ticket, device, at: now, seen: now, ...(profile ? { profile } : {}), ...(roomId ? { roomId } : {}) });
      // Line is longer than QUEUE_LIMIT: hand the earliest requester to the
      // administrator, who joins their room through a link shown in admin.
      if (d.queue.length > QUEUE_LIMIT) await handToAdmin(d);
      await save();
      return { status: "waiting", ticket, ...(roomId ? { roomId, who: "nikita" } : {}) } as JoinResult;
    }
    const waiter = d.queue.splice(idx, 1)[0];
    const { roomId, tokJoiner } = await makeMatch(d, waiter, device, profile, now);
    await save();
    return { status: "matched", roomId, token: tokJoiner, who: "mark", ready: !!profile, signedUp: (waiter.profile ? 1 : 0) + (profile ? 1 : 0) } as JoinResult;
  });
}

export type StatusResult = { status: "waiting"; long?: boolean } | { status: "none" } | { status: "matched"; roomId: string; token: string; who?: "mark" | "nikita"; ready?: boolean };

// A waiting person checked in (home screen poll, or their waiting room is
// open): mark them seen and pair them now if someone else asked while they
// were away.
async function checkIn(d: Data, w: Waiter, now: number): Promise<StatusResult> {
  w.seen = now;
  const others = d.queue.filter((x) => x !== w);
  const pi = pickPartner({ ...d, queue: others }, w.device, now);
  if (pi >= 0) {
    const partner = others[pi];
    d.queue = d.queue.filter((x) => x !== w && x !== partner);
    if (w.roomId) {
      // The person here now keeps their own room (it may be open on their
      // phone); the other waiter joins it and their room moves in.
      const { roomId, tokJoiner } = await makeMatch(d, w, partner.device, partner.profile, now, partner.roomId, partner.push, true);
      d.matches[partner.ticket] = { roomId, token: tokJoiner, at: now, who: "mark", ready: !!partner.profile };
      await save();
      const mw = d.matches[w.ticket];
      return { status: "matched", roomId, token: mw.token, who: "nikita", ready: !!w.profile } as StatusResult;
    }
    const { roomId, tokJoiner } = await makeMatch(d, partner, w.device, w.profile, now, undefined, w.push);
    d.matches[w.ticket] = { roomId, token: tokJoiner, at: now, who: "mark", ready: !!w.profile };
    await save();
    return { status: "matched", roomId, token: tokJoiner, who: "mark", ready: !!w.profile } as StatusResult;
  }
  await save();
  return { status: "waiting", long: now - w.at > LONG_WAIT } as StatusResult;
}

export function friendStatus(ticket: string): Promise<StatusResult> {
  return locked(async () => {
    const d = await load();
    prune(d);
    const m = d.matches[ticket];
    if (m) return { status: "matched", roomId: m.roomId, token: m.token, who: m.who, ready: !!m.ready } as StatusResult;
    const w = d.queue.find((x) => x.ticket === ticket);
    if (!w) return { status: "none" } as StatusResult;
    return checkIn(d, w, Date.now());
  });
}

// The waiting room itself is open on someone's phone: same check-in as the
// home screen's poll. Throttled by the caller.
export function friendSeenRoom(roomId: string): Promise<void> {
  return locked(async () => {
    const d = await load();
    prune(d);
    const w = d.queue.find((x) => x.roomId === roomId);
    if (w) await checkIn(d, w, Date.now());
  });
}

// They turned on notifications in their waiting room: prefer them when
// pairing (they can be told the moment someone joins).
export function friendRoomNotify(roomId: string): Promise<void> {
  return locked(async () => {
    const d = await load();
    const w = d.queue.find((x) => x.roomId === roomId);
    if (!w || w.notify) return;
    w.notify = true;
    await save();
  });
}

// "Stop looking" in a waiting room: out of the line, and the room closes.
export function friendCancelRoom(roomId: string): Promise<void> {
  return locked(async () => {
    const d = await load();
    d.queue = d.queue.filter((x) => x.roomId !== roomId);
    await save();
    closeWaitingRoom(roomId, "nikita");
  });
}

// A waiting person's app registers its push token for the match alert.
export function friendSetPush(ticket: string, push: WaiterPush): Promise<boolean> {
  return locked(async () => {
    const d = await load();
    const w = d.queue.find((x) => x.ticket === ticket);
    if (!w) return false;
    w.push = push;
    await save();
    return true;
  });
}

export function friendCancel(ticket: string): Promise<void> {
  return locked(async () => {
    const d = await load();
    const w = d.queue.find((x) => x.ticket === ticket);
    d.queue = d.queue.filter((x) => x.ticket !== ticket);
    await save();
    if (w) closeWaitingRoom(w.roomId, "nikita");
  });
}

// After a report or a leave: these two devices are never paired again.
export function friendBlock(a: string | undefined, b: string | undefined): Promise<void> {
  return locked(async () => {
    if (!a || !b || a === b) return;
    const d = await load();
    if (!d.blocks[a]) d.blocks[a] = [];
    if (!d.blocks[a].includes(b)) d.blocks[a].push(b);
    await save();
  });
}

// The other person left a brand-new match before this person got to it: put
// this person back at the front of the line (same profile). They only become
// matchable again once they check in (tap Make a friend), so nobody gets
// paired with someone who isn't around.
export function friendRequeue(device: string | undefined, profile?: FriendProfile): Promise<void> {
  return locked(async () => {
    if (!device || device === "admin") return;
    const d = await load();
    if (d.queue.some((w) => w.device === device)) return;
    d.queue.unshift({ ticket: rand12() + rand12(), device, at: Date.now(), seen: 0, ...(profile ? { profile } : {}) });
    await save();
  });
}

// ---- One new friend at a time (Mark, Dec 6) ----
// People were matched, then tapped Make a friend again right away and never
// answered in the room they'd just been matched into. Now Make a friend waits
// until they've answered once in their newest Make a friend room (the rooms
// screen says so, with a button to that room). Free again if that room
// closed or is gone.
type Gate = { busy: false } | { busy: true; roomId: string; side: "mark" | "nikita"; friend: string };

function answeredBy(s: any, k: "mark" | "nikita"): boolean {
  const a = (s && s.answers) || {};
  return Object.keys(a).some((day) => !!(a[day] && a[day][k] && a[day][k].text));
}

async function friendGateFor(d: Data, device: string): Promise<Gate> {
  const l = d.last && d.last[device];
  if (!l) return { busy: false };
  let s: any = null;
  try { s = await loadState(l.roomId); } catch { s = null; }
  const ok = s && s.origin === "friend" && !s.closed && !s.friendWaiting && s.friendDevices && s.friendDevices[l.side] === device;
  if (!ok) { delete d.last![device]; return { busy: false }; }
  if (answeredBy(s, l.side)) return { busy: false };
  const other = l.side === "mark" ? "nikita" : "mark";
  const p = s.people && s.people[other];
  return { busy: true, roomId: l.roomId, side: l.side, friend: p && p.name ? String(p.name).split(" ")[0] : "" };
}

// For the rooms screen: can this device make another friend right now?
export function friendGate(device: string): Promise<Gate> {
  return locked(async () => {
    const d = await load();
    if (d.queue.some((w) => w.device === device)) return { busy: false } as Gate;
    return friendGateFor(d, device);
  });
}

// Rooms matched before this existed: find each device's newest open match
// once, in the background (the limit starts for them when it finishes).
let backfilling = false;
function backfillLast(d: Data): void {
  if (backfilling) return;
  backfilling = true;
  (async () => {
    const last: Record<string, LastRoom> = {};
    for (const id of await listRoomIds()) {
      if (!id) continue;
      let s: any;
      try { s = await loadState(id); } catch { continue; }
      if (!s || s.origin !== "friend" || s.closed || s.friendWaiting || !s.friendDevices) continue;
      const at = Date.parse(s.friendMatchedAt || s.createdAt || "") || 0;
      for (const side of ["mark", "nikita"] as const) {
        const dev = s.friendDevices[side];
        if (!dev || dev === "admin") continue;
        if (!last[dev] || last[dev].at < at) last[dev] = { roomId: id, side, at };
      }
    }
    await locked(async () => {
      d.last = { ...last, ...(d.last || {}) };
      await save();
    });
    console.log("[friend] one-at-a-time backfill: " + Object.keys(last).length + " devices");
  })().catch((e) => { backfilling = false; console.log("[friend] backfill failed " + (e && e.message)); });
}
