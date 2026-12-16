// Nearune room → Vicini group (Mark, Dec 15): two people who share a room can
// start a separate group for up to 6, "Powered by Vicini". The room itself
// never changes: it stays two people, and only the person's own name and city
// go to the group, and only when that person taps.
//
// Railway: VICINI_IN_ROOMS = unset/off (default) | on | comma list of room ids (testing).
// Never shown in Make a friend rooms, or before both people have joined.
import type { PersonKey, State } from "./types";
import { isPerson } from "./types";
import { loadState, saveState } from "./storage";
import { langFromNearune } from "./circle-lang";
import { addMember, groupSummary, openPath, startGroup, type GroupType } from "./circle";
import { roomCode, roomConnections, roomCrown, roomDisconnect, roomGroups, viciniInRooms } from "./circle-connect";

export type ViciniLink = { gid: string; by: PersonKey; at: string; mids: Partial<Record<PersonKey, string>> };

function eligible(roomId: string, s: State): boolean {
  const p: any = s.people || {};
  return viciniInRooms(roomId) && (s as any).origin !== "friend" && !(s as any).closed && !!p.mark?.confirmed && !!p.nikita?.confirmed;
}

async function view(roomId: string, s: State, who: PersonKey, origin: string) {
  if (!eligible(roomId, s)) return { on: false };
  const link = (s as any).vicini as ViciniLink | undefined;
  const sum = link ? await groupSummary(link.gid) : null;
  if (!link || !sum) return { on: true, group: null };
  const mid = link.mids[who];
  const mine = !!mid && sum.mids.includes(mid);
  // Someone who left can only come back with a new invite, like anyone else.
  if (mid && !mine) return { on: true, group: null };
  // Both people's group is gone from the room once its starter has left it.
  if (!mine && !sum.mids.includes(link.mids[link.by] || "")) return { on: true, group: null };
  return {
    on: true,
    group: {
      name: sum.name, groupType: sum.groupType, count: sum.count, max: sum.max, by: link.by, mine, full: sum.count >= sum.max,
      invite: mine && sum.count < sum.max ? origin + sum.invitePath : null,
      open: mine ? origin + (await openPath(link.gid, mid!)) : null,
    },
  };
}

// Crowns (Mark, Dec 16): one for each Vicini group a person is in, seen by both
// people in the room. The group started from this room always has one, because
// the partner is already told about it. Any other group shows only after the
// person turns it on (off until then), so nobody learns of a group by
// surprise. Only the group's name and how many are in it, never who or what.
export type Crown = { name: string; count: number; max: number };
type MyGroup = Crown & { id: string; crown: boolean };
const BOTH: PersonKey[] = ["mark", "nikita"];

async function crowns(roomId: string, s: State, who: PersonKey): Promise<{ crowns: Record<PersonKey, Crown[]>; groups: MyGroup[] }> {
  const link = (s as any).vicini as ViciniLink | undefined;
  const roomGroup = link ? await groupSummary(link.gid).catch(() => null) : null;
  const all = { mark: [], nikita: [] } as Record<PersonKey, Crown[]>, groups: MyGroup[] = [];
  const size = (x: { name: string; count: number; max: number }): Crown => ({ name: x.name, count: x.count, max: x.max });
  // Someone who blocked the other sees, and shows, nothing.
  const blocked = BOTH.some((p) => !!(s as any).blocked?.[p]);
  for (const p of BOTH) {
    if (p !== who && blocked) continue;
    const inRoomGroup = !!roomGroup && roomGroup.mids.includes(link!.mids[p] || "");
    if (inRoomGroup) all[p].push(size(roomGroup!));
    for (const c of await roomGroups(roomId, p)) {
      if (inRoomGroup && c.gid === link!.gid) continue;
      if (p !== who && !c.crown) continue;
      const sum = await groupSummary(c.gid).catch(() => null);
      // Gone, or they've left it.
      if (!sum || !sum.connections.includes(c.id)) continue;
      if (c.crown) all[p].push(size(sum));
      if (p === who) groups.push({ id: c.id, ...size(sum), crown: c.crown });
    }
  }
  return { crowns: all, groups };
}

// One change at a time per room, so two quick taps can't make two groups.
const busy = new Map<string, Promise<unknown>>();
function inTurn<T>(roomId: string, fn: () => Promise<T>): Promise<T> {
  const next = (busy.get(roomId) || Promise.resolve()).catch(() => {}).then(fn);
  busy.set(roomId, next);
  next.finally(() => { if (busy.get(roomId) === next) busy.delete(roomId); }).catch(() => {});
  return next;
}

/** POST <room>/api/vicini { who, action?: "start" | "join" | "code" | "disconnect" | "crown", groupType?, groupName? } */
export async function handleViciniRoom(roomId: string, body: any, origin: string): Promise<{ status: number; body: any }> {
  const who = body?.who as PersonKey;
  if (!isPerson(who)) return { status: 400, body: { error: "invalid" } };
  if (!viciniInRooms(roomId)) return { status: 200, body: { on: false } };
  return inTurn(roomId, async () => {
    let s = await loadState(roomId);
    if (!eligible(roomId, s)) return { status: 200, body: { on: false } };
    const me: any = (s.people as any)[who];
    const person = { name: String(me.name || "").trim().slice(0, 40), location: String(me.location || "").trim(), lang: langFromNearune(me.language) };
    const cur = await view(roomId, s, who, origin);
    if (body.action === "start" && !(cur as any).group) {
      const groupType = (["friends", "family", "thruple"].includes(body.groupType) ? body.groupType : "friends") as GroupType;
      const groupName = String(body.groupName || "").trim().slice(0, 40);
      if (!groupName) return { status: 400, body: { error: "name" } };
      const r = await startGroup({ groupType, groupName, ...person });
      s = await saveState(roomId, (x: any) => { x.vicini = { gid: r.gid, by: who, at: new Date().toISOString(), mids: { [who]: r.mid } } satisfies ViciniLink; });
      console.log("[vicini-link] started room=" + (roomId || "main") + " group=" + r.gid);
    } else if (body.action === "join" && (cur as any).group && !(cur as any).group.mine) {
      const link = (s as any).vicini as ViciniLink;
      const mid = await addMember(link.gid, person);
      if (!mid) return { status: 409, body: { error: "full" } };
      s = await saveState(roomId, (x: any) => { if (x.vicini && x.vicini.gid === link.gid) x.vicini.mids[who] = mid; });
      console.log("[vicini-link] joined room=" + (roomId || "main") + " group=" + link.gid);
    }
    // A code that shows this person's song and travel city on their card in a
    // group they're already in (src/circle-connect.ts).
    if (body.action === "disconnect") await roomDisconnect(roomId, who);
    if (body.action === "crown") await roomCrown(roomId, who, String(body.id || ""), body.show === true);
    const code = body.action === "code" ? await roomCode(roomId, who) : null;
    const connected = await roomConnections(roomId, who).catch(() => 0);
    return { status: 200, body: { ...(await view(roomId, s, who, origin)), ...(await crowns(roomId, s, who)), connected, code } };
  });
}
