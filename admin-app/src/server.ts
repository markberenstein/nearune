// nearune-admin — standalone read/delete admin view over the same room
// storage the main Nearune app writes to. Deployed as its own Railway
// service so admin access has its own URL, its own secret, and doesn't add
// any surface area to the app your partner actually uses.
//
// Reuses the main app's storage and page-building code directly rather than
// duplicating it — this service and the main app deploy from the same repo,
// just with a different Railway "root directory", so these relative imports
// resolve at build time the same way a workspace package would.
import { listGroupIds, listRoomIds, loadState, dropCachedState, deleteRoom, removeFromEmailIndex, readSideFile, writeSideFile, roomExists, useS3, s3, photoKey, videoKey, puzzleImageKey, localPhotoPath, localVideoPath, localPuzzlePath } from "../../src/storage";
import { buildAdminPage, type AdminGroup, type AdminRoomSummary } from "../../src/admin-page";
import { funnelReport } from "../../src/funnel";
import { buildAnalyticsPage } from "../../src/analytics-page";
import { buildAdminHome } from "../../src/admin-home";
import type { PersonKey } from "../../src/types";
import { geocodeAny } from "../../src/geo";
import { US_ABBR } from "../../src/usstates";

// US people: show "City, ST" even when they typed just the city. Geocode
// lookups are cached for the life of the process so the Rooms page stays fast.
const US_STATE_ABBR: Record<string, string> = Object.fromEntries(Object.entries(US_ABBR).map(([ab, name]) => [name, ab]));
const placeCache = new Map<string, Promise<string>>();
function adminPlaceLabel(location: string): Promise<string> {
  const loc = (location || "").trim();
  if (!loc) return Promise.resolve("");
  let p = placeCache.get(loc);
  if (!p) {
    p = (async () => {
      try {
        const r = await geocodeAny(loc);
        if (!r || String(r.country_code || "").toUpperCase() !== "US") return loc;
        const ab = US_STATE_ABBR[String(r.admin1 || "").toLowerCase()];
        if (!ab) return loc;
        const city = loc.split(",")[0].trim() || String(r.name || "");
        return city + ", " + ab;
      } catch { return loc; }
    })();
    placeCache.set(loc, p);
  }
  return p;
}
import { ICON_180_B64, ICON_512_B64 } from "./icon";

const PORT = Number(Bun.env.PORT) || 3000;
const ADMIN_SECRET = Bun.env.ADMIN_SECRET || "";

function checkSecret(url: URL): boolean {
  return !!ADMIN_SECRET && url.searchParams.get("secret") === ADMIN_SECRET;
}

// Copies a room's photos, videos and current puzzle picture next to its state
// backup before "Delete selected" erases them. Throws if a copy fails, so the
// room is not deleted without its backup.
async function backupRoomMedia(roomId: string, state: any, prefix: string): Promise<void> {
  const items: { key: string; local: string; name: string }[] = [];
  for (const who of ["mark", "nikita"] as PersonKey[]) {
    items.push({ key: photoKey(roomId, who), local: localPhotoPath(roomId, who), name: "photo-" + who });
    items.push({ key: videoKey(roomId, who), local: localVideoPath(roomId, who), name: "video-" + who });
  }
  if (state && state.puzzleCurrentId) items.push({ key: puzzleImageKey(roomId, state.puzzleCurrentId), local: localPuzzlePath(roomId, state.puzzleCurrentId), name: "puzzle-" + state.puzzleCurrentId });
  for (const it of items) {
    if (useS3 && s3) {
      const f = s3.file(it.key);
      if (!(await f.exists())) continue;
      await s3.file(prefix + "/" + it.name).write(await f.arrayBuffer());
    } else {
      const f = Bun.file(it.local);
      if (!(await f.exists())) continue;
      await Bun.write("./local-" + (prefix + "/" + it.name).replace(/[\\/]/g, "-"), await f.arrayBuffer());
    }
  }
}

// Rooms and Analytics both need a summary of every room. Reading them one at a
// time from storage made each tab click take about half a minute, so they are
// read several at a time, and the result is reused for 30 seconds (any change
// made from this site clears it right away).
let summaryCache: { at: number; list: AdminRoomSummary[] } | null = null;
let summaryLoading: Promise<AdminRoomSummary[]> | null = null;
// Stale-while-revalidate: an older list is shown at once while a fresh one loads
// in the background, and the list is also loaded ahead of time (when the site
// starts and whenever the Home tab opens) so switching tabs never waits.
async function loadRoomSummaries(): Promise<AdminRoomSummary[]> {
  if (summaryCache) {
    if (Date.now() - summaryCache.at >= 30_000 && !summaryLoading) void refreshRoomSummaries().catch(() => {});
    return summaryCache.list;
  }
  return refreshRoomSummaries();
}
function warmRoomSummaries(): void {
  if (summaryLoading) return;
  if (summaryCache && Date.now() - summaryCache.at < 30_000) return;
  void refreshRoomSummaries().catch(() => {});
}
async function refreshRoomSummaries(): Promise<AdminRoomSummary[]> {
  if (summaryLoading) return summaryLoading;
  summaryLoading = (async () => {
    const ids = await listRoomIds();
    const out: (AdminRoomSummary | null)[] = new Array(ids.length).fill(null);
    let next = 0;
    async function worker() {
      while (next < ids.length) {
        const i = next++;
        const id = ids[i];
        try {
          out[i] = await summarizeRoom(id);
        } catch (err) {
          console.error("[admin] failed to load room " + id, err);
        }
      }
    }
    await Promise.all(Array.from({ length: 8 }, () => worker()));
    const list = out.filter((r): r is AdminRoomSummary => !!r);
    summaryCache = { at: Date.now(), list };
    return list;
  })().finally(() => { summaryLoading = null; });
  return summaryLoading;
}
// Vicini groups, straight from storage (the main app owns the live copy).
async function loadGroups(): Promise<AdminGroup[]> {
  const TYPES: Record<string, string> = { friends: "Friends", family: "Family", thruple: "Thruple" };
  const all = await Promise.all((await listGroupIds()).map(async (id): Promise<AdminGroup | null> => {
    try {
      const g = JSON.parse((await readSideFile("circle/" + id + ".json")) || "null");
      if (!g || g.deleted) return null;
      const people = (g.order as string[]).map((m) => g.members[m]).filter(Boolean);
      return {
        id, name: String(g.name || ""), type: TYPES[g.groupType] || "", key: String(g.groupType || ""), joined: people.filter((p: any) => p.id !== g.createdBy).map((p: any) => String(p.joinedAt || "")).filter(Boolean), count: people.length, max: g.maxPeople, createdAt: String(g.createdAt || ""),
        people: people.map((p: any) => String(p.name || "") + (p.location ? ", " + p.location : "")),
        lastActive: Object.keys(g.answers || {}).filter((d) => Object.keys(g.answers[d]).length).sort().pop() || null,
        days: (g.days || []).length, phones: people.filter((p: any) => p.push?.length).length, reports: (g.reports || []).length,
      };
    } catch (err) { console.error("[admin] failed to load group " + id, err); return null; }
  }));
  return all.filter((g): g is AdminGroup => !!g).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
async function summarizeRoom(id: string): Promise<AdminRoomSummary> {
  dropCachedState(id);
  const state = await loadState(id);
  const people = await Promise.all((["mark", "nikita"] as PersonKey[])
    .filter((k) => !!state.people?.[k])
    .map(async (k) => ({ who: k as string, name: state.people![k]!.name, confirmed: state.people![k]!.confirmed, location: await adminPlaceLabel(state.people![k]!.location || ""), tz: state.people![k]!.tz || "", seenFrom: (state.people![k] as any).seenFrom || null, homeSeenAt: (state.people![k] as any).homeSeenAt || null })));
  const answerKeys = Object.keys(state.answers).sort();
  const lastActive = answerKeys.length > 0 ? answerKeys[answerKeys.length - 1] : null;
  const pushCount = (["mark", "nikita"] as PersonKey[]).filter((k) => !!state.pushSubs?.[k]).length;
  const sAny: any = state;
  const nhieHist = (sAny.nhie && Array.isArray(sAny.nhie.history)) ? sAny.nhie.history : [];
  const nhieRounds = nhieHist.filter((r: any) => r && r.votes && r.votes.mark && r.votes.nikita).length
    + (sAny.nhie && sAny.nhie.votes && sAny.nhie.votes.mark && sAny.nhie.votes.nikita ? 1 : 0);
  const features = {
    voice: (["mark", "nikita"] as PersonKey[]).filter((k) => !!(state.people?.[k] as any)?.voiceId).length,
    puzzlePhotos: Math.max(Number(sAny.puzzleQueueTotal) || 0, (sAny.puzzleCurrentId ? 1 : 0) + (Number(sAny.puzzleSolvedCount) || 0)),
    puzzleSolved: Number(sAny.puzzleSolvedCount) || 0,
    nhieRounds,
    photos: (["mark", "nikita"] as PersonKey[]).filter((k) => !!(state.people?.[k] as any)?.photoAt).length,
  };
  return ({
    roomId: id,
    roomName: state.roomName || undefined,
    roomNo: (state as any).roomNo || undefined,
    createdAt: state.createdAt || null,
    people,
    via: state.createdVia || null,
    lastActive,
    daysAnswered: answerKeys.length,
    bothDays: answerKeys.filter((d) => { const a: any = state.answers[d]; return !!(a && a.mark && a.mark.text && a.nikita && a.nikita.text); }).length,
    pushCount,
    features,
    friend: state.origin === "friend",
    reported: !!state.reported,
    closed: !!state.closed,
    flagged: (state.flags || []).length,
    adminJoin: state.origin === "friend" && state.friendDevices?.mark === "admin" && !state.closed && !state.people?.mark && state.pendingInvite?.mark?.token
      ? "/j/" + id + "/" + state.pendingInvite.mark.token : undefined,
    invite: (() => {
      const fn: any = (state as any).funnel || {};
      const sentTimes = [fn.invite_shared, fn.invite_emailed].filter((t) => typeof t === "string" && isFinite(Date.parse(t))).sort();
      const conf = (["mark", "nikita"] as PersonKey[]).filter((k) => state.people?.[k]?.confirmed);
      const joins = conf.map((k) => (state.people![k] as any).joinedAt).filter((t: any) => typeof t === "string" && isFinite(Date.parse(t))).sort();
      const bothJoined = conf.length === 2;
      const via = Object.keys(fn).filter((k) => k.startsWith("invite_via_")).map((k) => k.slice(11)).join(", ") || null;
      const reach = fn.reach_yes ? "yes" : fn.reach_unsure ? "unsure" : fn.reach_notsent ? "notsent" : null;
      // Never went out in any way (shared, share completed, emailed or copied),
      // the same test as "Invite not sent yet" on the Overview card.
      const notSent = !(fn.invite_shared || fn.invite_share_done || fn.invite_emailed || fn.invite_copied);
      return { sentAt: sentTimes[0] || null, acceptedAt: bothJoined && joins.length ? joins[joins.length - 1] : null, bothJoined, via, reach, notSent };
    })(),
    // When each person finished sign-up. /api/register sets joinedAt;
    // /api/accept-invite doesn't, but keeps the used link with who and when.
    signups: (["mark", "nikita"] as PersonKey[]).map((k) => {
      const p: any = state.people?.[k];
      if (!p || !p.confirmed) return "";
      if (typeof p.joinedAt === "string" && isFinite(Date.parse(p.joinedAt))) return p.joinedAt;
      const used = Object.values((state as any).usedInvites || {})
        .filter((u: any) => u && u.who === k && typeof u.at === "string" && isFinite(Date.parse(u.at)))
        .map((u: any) => u.at as string).sort();
      return used[0] || "";
    }).filter(Boolean),
    remindable: (["mark", "nikita"] as PersonKey[])
      .filter((k) => state.people?.[k] && state.people[k]!.emailVerified === false && !!state.pendingConfirm?.[k]?.email)
      .map((k) => ({ who: k, name: state.people![k]!.name, reminders: state.pendingConfirm![k]!.reminders || 0, remindedAt: state.pendingConfirm![k]!.remindedAt || null })),
  });
}

Bun.serve({
  port: PORT,
  idleTimeout: 200,
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method !== "GET") summaryCache = null;
    if (req.method === "GET" && url.pathname === "/" && checkSecret(url)) warmRoomSummaries();

    if (req.method === "GET" && url.pathname === "/healthz") {
      return new Response("ok");
    }

    // Home-screen install support. The icon is public (it has to load without
    // the secret); the manifest carries the secret in its start_url, so it is
    // gated like the page itself.
    if (req.method === "GET" && (url.pathname === "/apple-touch-icon.png" || url.pathname === "/icon-512.png")) {
      const b64 = url.pathname === "/icon-512.png" ? ICON_512_B64 : ICON_180_B64;
      return new Response(Buffer.from(b64, "base64"), { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } });
    }
    if (req.method === "GET" && url.pathname === "/manifest.webmanifest") {
      if (!checkSecret(url)) return new Response("Not found", { status: 404 });
      const start = "/?secret=" + encodeURIComponent(url.searchParams.get("secret") || "");
      return new Response(JSON.stringify({
        name: "Nearune Admin",
        short_name: "Nearune Admin",
        start_url: start,
        scope: "/",
        display: "standalone",
        background_color: "#FBF3EC",
        theme_color: "#FBF3EC",
        icons: [
          { src: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
        ],
      }), { headers: { "content-type": "application/manifest+json", "cache-control": "no-store" } });
    }

    if (req.method === "GET" && url.pathname === "/") {
      if (!checkSecret(url)) return new Response("Not found", { status: 404 });
      let raw: string | null = null;
      let histRaw: string | null = null;
      try { raw = await readSideFile("admin-stats.json"); } catch (err) { console.error("[admin] stats read failed", err); }
      try { histRaw = await readSideFile("admin-stats-history.json"); } catch (err) { console.error("[admin] stats history read failed", err); }
      return new Response(buildAdminHome(raw, url.searchParams.get("secret") || "", url.searchParams.get("msg") || "", histRaw), {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
      });
    }

    if (req.method === "POST" && url.pathname === "/refresh-stats") {
      if (!checkSecret(url)) return new Response("Not found", { status: 404 });
      const appUrl = (Bun.env.APP_URL || "").replace(/\/$/, "");
      const cron = Bun.env.CRON_SECRET || "";
      let msg = "refresh_failed";
      if (!appUrl || !cron) msg = "not_configured";
      else {
        try {
          const r = await fetch(appUrl + "/api/admin/stats-refresh", { method: "POST", headers: { "x-cron-secret": cron }, signal: AbortSignal.timeout(58_000) });
          const d: any = await r.json().catch(() => ({}));
          if (d && d.ok) msg = d.pending ? "refresh_pending" : "refreshed";
        } catch (err) { console.error("[admin] stats refresh failed", err); }
      }
      return Response.redirect(url.origin + "/?secret=" + encodeURIComponent(url.searchParams.get("secret") || "") + "&msg=" + msg, 303);
    }

    if (req.method === "GET" && (url.pathname === "/rooms" || url.pathname === "/analytics")) {
      if (!checkSecret(url)) return new Response("Not found", { status: 404 });
      const summaries: AdminRoomSummary[] = (await loadRoomSummaries()).slice();
      summaries.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
      if (url.pathname === "/analytics") {
        const fdays = [7, 30, 90].includes(Number(url.searchParams.get("fdays"))) ? Number(url.searchParams.get("fdays")) : 7;
        let funnel = null;
        try { funnel = await funnelReport(fdays, true); } catch (err) { console.error("[admin] funnel report failed", err); }
        const groups = await loadGroups().catch((err) => { console.error("[admin] groups failed", err); return [] as AdminGroup[]; });
        return new Response(buildAnalyticsPage(summaries, funnel, url.searchParams.get("secret") || "", groups), {
          headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
        });
      }
      // The Rooms tab lists real rooms only: someone signed up, or a Make a
      // friend room waiting on its match. Unfinished sign-ups are counted on
      // the Home tab instead (and removed after 24 hours).
      const realRooms = summaries.filter((r) => r.people.length > 0 || r.friend);
      const groups = await loadGroups().catch((err) => { console.error("[admin] groups failed", err); return [] as AdminGroup[]; });
      return new Response(buildAdminPage(realRooms, url.searchParams.get("secret") || "", url.searchParams.get("msg") || "", groups), {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
      });
    }

    if (req.method === "POST" && url.pathname === "/delete-room") {
      if (!checkSecret(url)) return new Response("Not found", { status: 404 });
      let targetRoomId = "";
      try {
        const body = await req.formData();
        targetRoomId = String(body.get("roomId") || "");
      } catch {}
      // The legacy main room (empty id) is never deletable from here — see
      // the note on buildAdminPage's rows for why.
      if (targetRoomId) {
        const cur = await loadState(targetRoomId);
        if (cur.people) {
          for (const key of Object.keys(cur.people) as PersonKey[]) {
            const hash = cur.people[key]?.emailHash;
            if (hash) removeFromEmailIndex(hash, targetRoomId, key).catch(() => {});
          }
        }
        await deleteRoom(targetRoomId);
      }
      return Response.redirect(url.origin + "/rooms?secret=" + encodeURIComponent(url.searchParams.get("secret") || ""), 303);
    }

    // Delete selected: several rooms at once from the Rooms page. The page
    // sends the room ids plus how many the admin confirmed; if those don't
    // match, nothing is deleted. Each room's state (and any photo, video or
    // puzzle picture) is copied to backups/deleted-rooms/<day>/<id>/ first;
    // if that copy fails, the room is left alone. The original room is never
    // deleted from here.
    if (req.method === "POST" && url.pathname === "/delete-selected") {
      if (!checkSecret(url)) return new Response("Not found", { status: 404 });
      let ids: string[] = [];
      let expected = -1;
      try {
        const body = await req.formData();
        ids = body.getAll("roomId").map((v) => String(v).trim());
        expected = Number(body.get("count"));
      } catch {}
      const unique = [...new Set(ids)];
      let deleted = 0, skipped = 0, failed = 0;
      if (unique.length > 0 && unique.length <= 500 && expected === unique.length && unique.length === ids.length) {
        const day = new Date().toISOString().slice(0, 10);
        for (const id of unique) {
          if (!id || !/^[a-z0-9_-]{1,60}$/i.test(id)) { skipped++; continue; }
          try {
            if (!(await roomExists(id))) { skipped++; continue; }
            dropCachedState(id);
            const cur = await loadState(id);
            const prefix = "backups/deleted-rooms/" + day + "/" + id;
            await writeSideFile(prefix + "/state.json", JSON.stringify(cur));
            await backupRoomMedia(id, cur, prefix);
            if (cur.people) {
              for (const key of Object.keys(cur.people) as PersonKey[]) {
                const hash = cur.people[key]?.emailHash;
                if (hash) removeFromEmailIndex(hash, id, key).catch(() => {});
              }
            }
            await deleteRoom(id);
            deleted++;
            console.log("[admin] deleted room " + id + " (delete selected, backup " + prefix + ")");
          } catch (err) {
            failed++;
            console.error("[admin] delete selected: room " + id + " not deleted", err);
          }
        }
        console.log("[admin] delete selected: " + deleted + " deleted, " + skipped + " skipped, " + failed + " failed");
      } else {
        console.log("[admin] delete selected: refused (got " + ids.length + " ids, " + unique.length + " unique, count " + expected + ")");
      }
      summaryCache = null;
      return Response.redirect(url.origin + "/rooms?secret=" + encodeURIComponent(url.searchParams.get("secret") || "") + "&msg=bulk_" + deleted + "_" + skipped + "_" + failed, 303);
    }

    // Ends a room without erasing it: both people see "this room has ended".
    if (req.method === "POST" && url.pathname === "/close-room") {
      if (!checkSecret(url)) return new Response("Not found", { status: 404 });
      let rid = "";
      try { rid = String((await req.formData()).get("roomId") || ""); } catch {}
      let cmsg = "error";
      const cApp = (Bun.env.APP_URL || "").replace(/\/$/, "");
      const cCron = Bun.env.CRON_SECRET || "";
      if (!cApp || !cCron) cmsg = "not_configured";
      else if (rid) {
        try {
          const r = await fetch(cApp + "/api/admin/close", {
            method: "POST",
            headers: { "content-type": "application/json", "x-cron-secret": cCron },
            body: JSON.stringify({ roomId: rid }),
          });
          cmsg = r.ok ? "closed" : "error";
        } catch (err) {
          console.error("[admin] close failed", err);
        }
      }
      return Response.redirect(url.origin + "/rooms?secret=" + encodeURIComponent(url.searchParams.get("secret") || "") + "&msg=" + cmsg, 303);
    }

    // Skips a room's current Never Have I Ever prompt. Goes through the main
    // app so its in-memory copy of the room is updated, not overwritten.
    if (req.method === "POST" && url.pathname === "/nhie-refresh") {
      if (!checkSecret(url)) return new Response("Not found", { status: 404 });
      let rid = "";
      try { rid = String((await req.formData()).get("roomId") || ""); } catch {}
      let nmsg = "nhie_failed";
      const nApp = (Bun.env.APP_URL || "").replace(/\/$/, "");
      const nCron = Bun.env.CRON_SECRET || "";
      if (!nApp || !nCron) nmsg = "not_configured";
      else if (rid) {
        try {
          const r = await fetch(nApp + "/api/admin/nhie-refresh", {
            method: "POST",
            headers: { "content-type": "application/json", "x-cron-secret": nCron },
            body: JSON.stringify({ roomId: rid }),
          });
          nmsg = r.ok ? "nhie_refreshed" : "nhie_failed";
        } catch (err) {
          console.error("[admin] nhie refresh failed", err);
        }
      }
      return Response.redirect(url.origin + "/rooms?secret=" + encodeURIComponent(url.searchParams.get("secret") || "") + "&msg=" + nmsg, 303);
    }

    // Changes a room's display name (the title at the top of the room). The
    // room code and invite links never change. Goes through the main app so
    // its in-memory copy of the room is updated rather than overwritten.
    if (req.method === "POST" && url.pathname === "/rename-room") {
      if (!checkSecret(url)) return new Response("Not found", { status: 404 });
      let rid = "", newName = "", newCode = "";
      try {
        const body = await req.formData();
        rid = String(body.get("roomId") || "");
        newName = String(body.get("name") || "");
        newCode = String(body.get("code") || "");
      } catch {}
      let rmsg = "rename_failed";
      const rApp = (Bun.env.APP_URL || "").replace(/\/$/, "");
      const rCron = Bun.env.CRON_SECRET || "";
      if (!rApp || !rCron) rmsg = "not_configured";
      else if (rid) {
        try {
          const r = await fetch(rApp + "/api/admin/rename", {
            method: "POST",
            headers: { "content-type": "application/json", "x-cron-secret": rCron },
            body: JSON.stringify({ roomId: rid, name: newName, code: newCode }),
          });
          const rd: any = await r.json().catch(() => ({}));
          rmsg = r.ok ? "renamed" : rd && rd.error === "code_taken" ? "code_taken" : rd && rd.error === "bad_code" ? "bad_code" : "rename_failed";
        } catch (err) {
          console.error("[admin] rename failed", err);
        }
      }
      return Response.redirect(url.origin + "/rooms?secret=" + encodeURIComponent(url.searchParams.get("secret") || "") + "&msg=" + rmsg, 303);
    }

    // Corrects where a person is registered (city and timezone).
    if (req.method === "POST" && url.pathname === "/set-location") {
      if (!checkSecret(url)) return new Response("Not found", { status: 404 });
      let lrid = "", lwho = "", lloc = "";
      try {
        const body = await req.formData();
        lrid = String(body.get("roomId") || "");
        lwho = String(body.get("who") || "");
        lloc = String(body.get("location") || "");
      } catch {}
      let lmsg = "location_failed";
      const lApp = (Bun.env.APP_URL || "").replace(/\/$/, "");
      const lCron = Bun.env.CRON_SECRET || "";
      if (!lApp || !lCron) lmsg = "not_configured";
      else if (lrid && lloc) {
        try {
          const r = await fetch(lApp + "/api/admin/location", {
            method: "POST",
            headers: { "content-type": "application/json", "x-cron-secret": lCron },
            body: JSON.stringify({ roomId: lrid, who: lwho, location: lloc }),
          });
          const rd: any = await r.json().catch(() => ({}));
          lmsg = r.ok ? "location_set" : rd && rd.error === "city_required" ? "city_required" : "location_failed";
        } catch (err) {
          console.error("[admin] set-location failed", err);
        }
      }
      return Response.redirect(url.origin + "/rooms?secret=" + encodeURIComponent(url.searchParams.get("secret") || "") + "&msg=" + lmsg, 303);
    }

    // Home "Remind" button: sends one notification to the person who set up
    // the room, through the main app. The Home page knows rooms by number
    // only, so the room is looked up here.
    if (req.method === "POST" && url.pathname === "/invite-remind") {
      if (!checkSecret(url)) return new Response("Not found", { status: 404 });
      let roomNo = 0;
      try { roomNo = Number((await req.formData()).get("roomNo")) || 0; } catch {}
      let imsg = "invite_failed";
      const iApp = (Bun.env.APP_URL || "").replace(/\/$/, "");
      const iCron = Bun.env.CRON_SECRET || "";
      if (!iApp || !iCron) imsg = "not_configured";
      else if (roomNo > 0) {
        let rid = "";
        for (const id of await listRoomIds()) {
          if (!id) continue;
          try { dropCachedState(id); const st: any = await loadState(id); if (Number(st.roomNo) === roomNo) { rid = id; break; } } catch {}
        }
        if (!rid) imsg = "invite_nothing";
        else {
          try {
            const r = await fetch(iApp + "/api/admin/invite-remind", {
              method: "POST",
              headers: { "content-type": "application/json", "x-cron-secret": iCron },
              body: JSON.stringify({ roomId: rid }),
            });
            const d: any = await r.json().catch(() => ({}));
            imsg = d && d.ok ? "invite_reminded"
              : d && d.error === "too_soon" ? "invite_too_soon"
              : d && d.error === "no_push" ? "invite_no_push"
              : d && d.error === "nothing_pending" ? "invite_nothing"
              : "invite_failed";
          } catch (err) {
            console.error("[admin] invite remind failed", err);
          }
        }
      }
      return Response.redirect(url.origin + "/?secret=" + encodeURIComponent(url.searchParams.get("secret") || "") + "&msg=" + imsg, 303);
    }

    if (req.method === "POST" && url.pathname === "/remind-room") {
      if (!checkSecret(url)) return new Response("Not found", { status: 404 });
      let rid = "", who = "";
      try {
        const body = await req.formData();
        rid = String(body.get("roomId") || "");
        who = String(body.get("who") || "");
      } catch {}
      let msg = "error";
      const appUrl = (Bun.env.APP_URL || "").replace(/\/$/, "");
      const cron = Bun.env.CRON_SECRET || "";
      if (!appUrl || !cron) {
        msg = "not_configured";
      } else if (rid && (who === "mark" || who === "nikita")) {
        try {
          const r = await fetch(appUrl + "/api/admin/remind", {
            method: "POST",
            headers: { "content-type": "application/json", "x-cron-secret": cron },
            body: JSON.stringify({ roomId: rid, who }),
          });
          const d: any = await r.json().catch(() => ({}));
          const known = ["too_soon", "max_reminders", "nothing_pending", "no_email_kept"];
          msg = d && d.ok ? "sent" : d && known.includes(d.error) ? d.error : "send_failed";
        } catch (err) {
          console.error("[admin] remind failed", err);
        }
      }
      return Response.redirect(url.origin + "/rooms?secret=" + encodeURIComponent(url.searchParams.get("secret") || "") + "&msg=" + msg, 303);
    }

    return new Response("Not found", { status: 404 });
  },
});

console.log("[nearune-admin] listening on :" + PORT);

// Load the room list once at startup so the first Rooms click is fast.
setTimeout(() => warmRoomSummaries(), 3000);
