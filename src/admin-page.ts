import { ADMIN_HEAD, ADMIN_THEME_CSS, ADMIN_PTR, adminTabs } from "./admin-theme";
// Nearune — HTML for the standalone admin app's room-list page. Lives here
// (not in page.ts) so both the main app and the separate admin-app service
// can import it without either pulling in the other's unrelated code.

export type AdminRoomSummary = {
  roomId: string;
  // Display name the first partner typed (shown as the room title), if any.
  roomName?: string;
  roomNo?: number;
  createdAt: string | null;
  people: { who?: string; name: string; confirmed: boolean; location?: string; tz?: string; seenFrom?: { near: string; km: number; at: string } | null; homeSeenAt?: string | null }[];
  // Device, app-or-web and language the room was created from (no IP kept).
  via?: string | null;
  lastActive: string | null;
  daysAnswered: number;
  // Number of days on which BOTH people answered (for the funnel).
  bothDays?: number;
  pushCount: number;
  // People whose email sign-up is unconfirmed AND whose email we still hold,
  // so a reminder can be sent. reminders = how many have gone out already.
  remindable?: { who: string; name: string; reminders: number; remindedAt: string | null }[];
  // "Make a friend" rooms (matched strangers): friend = made by the matcher,
  // reported = someone reported the other person, closed = the room has ended.
  friend?: boolean;
  // How many messages tripped the vulgar/NSFW screen.
  flagged?: number;
  // Path of the invite link for the administrator, when this friend room is waiting for admin to join.
  adminJoin?: string;
  reported?: boolean;
  closed?: boolean;
  // Feature use in this room (counts only, no content).
  features?: { voice: number; puzzlePhotos: number; puzzleSolved: number; nhieRounds: number; photos: number };
  // Invite timing (normal rooms only). sentAt = first time the invite went
  // out (link shared or copied, or emailed). acceptedAt = when the invited
  // person finished sign-up; null with bothJoined = joined before join times
  // were recorded (Nov 22, 2026).
  invite?: { sentAt: string | null; acceptedAt: string | null; bothJoined: boolean; via?: string | null; reach?: string | null; notSent?: boolean };
  // ISO time each person in the room finished sign-up: the same moment the
  // app sends the funnel's "signed_up" (register or accept invite). Used by
  // Analytics' "Sign-up activity per hour".
  signups?: string[];
};

// Waiting for their partner with the invite never sent, and the room is over
// 7 days old (Mark, Dec 13: the "Select" shortcut for clearing these out).
// Make a friend rooms, closed rooms and test names are never picked.
function staleUnsent(r: AdminRoomSummary): boolean {
  if (!r.roomId || r.friend || r.closed || !r.invite || !r.invite.notSent) return false;
  if (r.people.filter((p) => p.confirmed).length !== 1) return false;
  if (r.people.some((p) => /^test/i.test(String(p.name || "").trim()))) return false;
  const t = r.createdAt ? Date.parse(r.createdAt) : NaN;
  return isFinite(t) && Date.now() - t > 7 * 86400000;
}

// "2 h 5 min", "3 days 4 h", "12 min".
export function adminDuration(ms: number): string {
  if (!isFinite(ms) || ms < 0) return "";
  const m = Math.round(ms / 60000);
  if (m < 1) return "under 1 min";
  if (m < 60) return m + " min";
  const h = Math.floor(m / 60), mm = m % 60;
  if (h < 48) return h + " h" + (mm ? " " + mm + " min" : "");
  const d = Math.floor(h / 24), hh = h % 24;
  return d + " days" + (hh ? " " + hh + " h" : "");
}

export function adminEsc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Simple secret-gated page listing every room's creation time and recent
// activity — no answer text or photos, just enough to tell whether a room
// was created and whether it's being used. `secret` is embedded into each
// row's delete form so the action stays gated the same way the page itself
// is, without a separate login step.
const NOTICES: Record<string, string> = {
  sent: "Reminder email sent.",
  closed: "Room closed. Both people will see that it has ended.",
  renamed: "Room updated.",
  nhie_refreshed: "Never Have I Ever refreshed. Both people get a new prompt within a few seconds.",
  nhie_failed: "Could not refresh Never Have I Ever. Check the logs.",
  location_set: "Location updated.",
  city_required: "That location needs to be a city (for example, Palo Alto, CA). Nothing was changed.",
  location_failed: "Could not update the location. Check the logs.",
  code_taken: "That room code is already in use. Nothing was changed.",
  bad_code: "Room codes use only letters and numbers (4 to 40 characters). Nothing was changed.",
  rename_failed: "Could not rename that room. Check the logs.",
  too_soon: "A reminder went out in the last 20 hours; try again later.",
  max_reminders: "3 reminders already sent to this person.",
  nothing_pending: "Nothing pending for that person (they may have just confirmed).",
  no_email_kept: "No email on file (older than 7 days or registered before reminders existed).",
  send_failed: "The email provider refused the send. Check the logs.",
  not_configured: "Reminders aren't set up on this service yet (CRON_SECRET / APP_URL).",
  error: "Something went wrong sending the reminder.",
};

// Sign-up funnel over normal (invite) rooms: not the original room, not Make a
// friend matches. "Last 7 days" counts rooms created in the past week.
export function funnelHtml(rooms: AdminRoomSummary[]): string {
  const base = rooms.filter((r) => r.roomId && !r.friend && !r.closed);
  const weekAgo = Date.now() - 7 * 24 * 3600 * 1000;
  const stages = (list: AdminRoomSummary[]) => {
    const registered = list.filter((r) => r.people.some((p) => p.confirmed));
    const joined = list.filter((r) => r.people.filter((p) => p.confirmed).length >= 2);
    const bothOnce = list.filter((r) => (r.bothDays || 0) >= 1);
    const back = list.filter((r) => (r.bothDays || 0) >= 2);
    return [list.length, registered.length, joined.length, bothOnce.length, back.length];
  };
  const all = stages(base);
  const wk = stages(base.filter((r) => r.createdAt && Date.parse(r.createdAt) >= weekAgo));
  const labels = ["Room created", "Signed up", "Partner joined", "Both answered a day", "Both answered 2+ days"];
  const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) + "%" : "\u2014");
  const rowsHtml = labels
    .map((l, i) => `<tr><td>${l}</td><td>${all[i]}</td><td>${i === 0 ? "" : pct(all[i], all[i - 1])}</td><td>${wk[i]}</td><td>${i === 0 ? "" : pct(wk[i], wk[i - 1])}</td></tr>`)
    .join("");
  // Who is stuck, and who can still be reached by a notification.
  const waiting = base.filter((r) => r.people.some((p) => p.confirmed) && r.people.filter((p) => p.confirmed).length < 2);
  const oldWaiting = waiting.filter((r) => r.createdAt && Date.parse(r.createdAt) < Date.now() - 24 * 3600 * 1000);
  const reachable = oldWaiting.filter((r) => r.pushCount > 0).length;
  return `<h2>Room funnel</h2>
  <div class="tblwrap"><table class="funnel">
    <thead><tr><th>Step</th><th>All time</th><th>of previous</th><th>Last 7 days</th><th>of previous</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table></div>
  <p class="sub" style="margin-top:10px">${waiting.length} room${waiting.length === 1 ? " is" : "s are"} waiting for a partner; ${oldWaiting.length} for over 24 hours, and ${reachable} of those can still get a notification. Excludes the original room and Make a friend matches.</p>`;
}

// "Delete selected" result, sent back as bulk_<deleted>_<skipped>_<failed>.
function bulkNotice(notice: string): string {
  const m = /^bulk_(\d+)_(\d+)_(\d+)$/.exec(notice || "");
  if (!m) return "";
  const [d, s, f] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (d === 0 && s === 0 && f === 0) return "Nothing was deleted (the selection didn't match). Please select the rooms again.";
  let t = "Deleted " + d + " room" + (d === 1 ? "" : "s") + ". Each was backed up first (storage: backups/deleted-rooms/).";
  if (s) t += " " + s + " skipped (already gone, or the original room).";
  if (f) t += " " + f + " not deleted because the backup or delete failed; check the logs.";
  return t;
}

// Vicini groups (src/circle.ts), in their own table: never mixed into the
// two-person rooms or their counts. No answers or photos.
export type AdminGroup = { id: string; name: string; type: string; key: string; joined: string[]; count: number; max: number; people: string[]; createdAt: string; lastActive: string | null; days: number; phones: number; reports: number };
export function groupsHtml(groups: AdminGroup[]): string {
  if (!groups.length) return "";
  const rows = groups.map((g) => `<tr><td><b>Group (${g.count}/${g.max})</b><br>${adminEsc(g.name)}<br><span class="muted">${adminEsc(g.id)}, ${adminEsc(g.type)}</span></td><td>${g.people.map(adminEsc).join("<br>")}</td><td>${adminEsc(g.createdAt.slice(0, 10))}</td><td>${g.lastActive ? adminEsc(g.lastActive) : '<span class="muted">not yet</span>'}</td><td>${g.days}</td><td>${g.phones}</td><td>${g.reports ? '<span class="flag">' + g.reports + "</span>" : "0"}</td></tr>`).join("");
  return `<h2>Vicini groups</h2>
  <p class="sub">${groups.length} group${groups.length === 1 ? "" : "s"}. Not counted in the rooms below or in the join goal.</p>
  <div class="tblwrap" style="margin-bottom:28px"><table>
    <thead><tr><th>Group</th><th>People</th><th>Started</th><th>Last answer</th><th>Complete days</th><th>Notifications on</th><th>Reports</th></tr></thead>
    <tbody>${rows}</tbody>
  </table></div>`;
}

export function buildAdminPage(rooms: AdminRoomSummary[], secret: string, notice = "", groups: AdminGroup[] = []): string {
  const bulkText = bulkNotice(notice);
  const noticeHtml = bulkText ? `<p class="notice">${adminEsc(bulkText)}</p>` : notice && NOTICES[notice] ? `<p class="notice">${adminEsc(NOTICES[notice])}</p>` : "";
  const secretQS = "secret=" + encodeURIComponent(secret);
  const rows = rooms
    .map((r) => {
      const label = (r.roomNo ? "#" + r.roomNo + " \u00b7 " : "") + (r.roomId ? adminEsc(r.roomId) : "Original room");
      const created = r.createdAt ? "<span class=\"local-time\" data-ts=\"" + adminEsc(r.createdAt) + "\">" + adminEsc(new Date(r.createdAt).toLocaleString("en-US")) + " UTC</span>" : "<span class=\"muted\">unknown</span>";
      const people =
        r.people.length === 0
          ? "<span class=\"muted\">no one registered</span>"
          : r.people.map((p) => adminEsc(p.name) + (p.confirmed ? "" : " <span class=\"muted\">(pending)</span>") + ((r.remindable || []).some((x) => x.name === p.name) ? " <span class=\"muted\">(email unconfirmed)</span>" : "")).join(", ");
      // Where: each registered person's own location, plus how the room was
      // created (device and language) — the only origin hints that are kept.
      // Each person's place plus their time zone and current local time.
      const zone = (tz?: string) => {
        if (!tz) return "<span class=\"muted\">time zone unknown</span>";
        try {
          const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit", timeZoneName: "short" }).formatToParts(new Date());
          const time = parts.filter((x) => x.type !== "timeZoneName").map((x) => x.value).join("").trim();
          const abbr = (parts.find((x) => x.type === "timeZoneName") || { value: "" }).value;
          const city = tz.split("/").pop()!.replace(/_/g, " ");
          const label = /^GMT/.test(abbr) ? city + " time (" + abbr + ")" : abbr;
          return "<span class=\"muted\" title=\"" + adminEsc(tz) + "\">" + adminEsc(label) + " \u00b7 " + adminEsc(time) + " now</span>";
        } catch { return "<span class=\"muted\">" + adminEsc(tz) + "</span>"; }
      };
      // Where their connection last looked to be (Nov 28): at home, traveling
      // (far now, seen at home before) or never seen near the city they typed.
      const ago = (iso: string) => {
        const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
        return m < 60 ? m + "m ago" : m < 48 * 60 ? Math.round(m / 60) + "h ago" : Math.round(m / 1440) + "d ago";
      };
      const seen = (p: AdminRoomSummary["people"][number]) => {
        const sf = p.seenFrom;
        if (!sf || !sf.at) return "";
        const km = sf.km >= 1000 ? Math.round(sf.km / 100) * 100 : Math.round(sf.km / 10) * 10;
        const where = "near " + adminEsc(sf.near) + " (" + km.toLocaleString("en-US") + " km) \u00b7 " + ago(sf.at);
        if (sf.km < 300) return "<br><span class=\"muted\">\ud83c\udfe0 at home: " + where + "</span>";
        if (p.homeSeenAt) return "<br><span style=\"color:#b45309\">\u2708\ufe0f traveling: " + where + "</span>";
        return "<br><span style=\"color:#b91c1c\">\u26a0\ufe0f never seen near " + adminEsc(p.location || "their city") + ": " + where + "</span>";
      };
      const locs = r.people.filter((p) => p.location || p.tz).map((p) => adminEsc(p.name) + ": " + (p.location ? adminEsc(p.location) : "<span class=\"muted\">no location</span>") + "<br>" + zone(p.tz) + seen(p));
      const where =
        (locs.length ? locs.join("<br>") : "<span class=\"muted\">no location yet</span>") +
        (r.via ? "<br><span class=\"muted\">via " + adminEsc(r.via) + "</span>" : "");
      // Invite timing: when it went out, when it was accepted, how long it took.
      const lt = (iso: string) => "<span class=\"local-time\" data-ts=\"" + adminEsc(iso) + "\">" + adminEsc(new Date(iso).toLocaleString("en-US")) + " UTC</span>";
      const inv = r.invite;
      let inviteLine = "";
      if (inv && !r.friend && r.people.length > 0) {
        const sentPart = inv.sentAt ? "Invite sent " + lt(inv.sentAt) : "Invite sent <span class=\"muted\">(time not recorded)</span>";
        if (inv.bothJoined) {
          const accPart = inv.acceptedAt ? "accepted " + lt(inv.acceptedAt) : "accepted <span class=\"muted\">(time not recorded, joined before Nov 22)</span>";
          const took = inv.sentAt && inv.acceptedAt ? adminDuration(Date.parse(inv.acceptedAt) - Date.parse(inv.sentAt)) : "";
          inviteLine = sentPart + "<br>" + accPart + (took ? "<br><b>Took " + adminEsc(took) + "</b>" : "");
        } else if (inv.sentAt) {
          inviteLine = sentPart + "<br><span class=\"muted\">not accepted yet (waiting " + adminEsc(adminDuration(Date.now() - Date.parse(inv.sentAt))) + ")</span>";
        } else {
          inviteLine = "<span class=\"muted\">Invite not sent yet</span>";
        }
        if (inv.via) inviteLine += "<br><span class=\"muted\">shared by " + adminEsc(inv.via) + "</span>";
        if (inv.reach) inviteLine += "<br>Inviter says: <b>" + (inv.reach === "yes" ? "they saw it" : inv.reach === "unsure" ? "not sure they got it" : "didn't send it") + "</b>";
                inviteLine = "<div class=\"invline\">" + inviteLine + "</div>";
      }
      const active = r.lastActive ? adminEsc(r.lastActive) : "<span class=\"muted\">no answers yet</span>";
      // Plain words: "joined" used to mean only the creator had signed up.
      const confirmedN = r.people.filter((p) => p.confirmed).length;
      const bothIn = confirmedN >= 2 || !!(r.invite && r.invite.bothJoined);
      const status = bothIn ? (r.daysAnswered > 0 ? "active" : "both") : r.people.length > 0 ? "joined" : "empty";
      const statusText = status === "active" ? "both in, answering" : status === "both" ? "both joined" : status === "joined" ? (r.friend ? "waiting for match" : "waiting for partner") : "not signed up";
      // The legacy "main room" (empty roomId) has no delete control here —
      // it's reachable only through the in-app "Delete my data" flow, so a
      // stray click on this page can't wipe the room actually in use.
      const remind = (r.remindable || [])
        .map((x) => `<form method="POST" action="/remind-room?${secretQS}" style="margin-bottom:6px">
            <input type="hidden" name="roomId" value="${adminEsc(r.roomId)}">
            <input type="hidden" name="who" value="${adminEsc(x.who)}">
            <button type="submit" class="remind-btn">Remind ${adminEsc(x.name)}</button>
            ${x.reminders ? `<span class="muted" style="font-size:0.72rem">sent ${x.reminders}\u00d7</span>` : ""}
          </form>`)
        .join("");
      const flags =
        (r.friend ? ` <span class="muted">friend match</span>` : "") +
        (r.reported ? ` <span class="flag">REPORTED</span>` : "") +
        (r.flagged ? ` <span class="flag">${r.flagged} FLAGGED MSG</span>` : "") +
        (r.adminJoin ? ` <a class="flag" href="https://nearune.ai${adminEsc(r.adminJoin)}" target="_blank">JOIN AS ADMIN</a>` : "") +
        (r.closed ? ` <span class="muted">closed</span>` : "");
      const closeBtn = r.roomId && !r.closed
        ? `<form method="POST" action="/close-room?${secretQS}" style="margin-bottom:6px" onsubmit="return confirm('Close room ${adminEsc(r.roomId)}? Both people will see that the room has ended.');">
            <input type="hidden" name="roomId" value="${adminEsc(r.roomId)}">
            <button type="submit" class="del-btn">Close</button>
          </form>`
        : "";
      const nhieBtn = r.roomId && !r.closed
        ? `<form method="POST" action="/nhie-refresh?${secretQS}" style="margin-bottom:6px" onsubmit="return confirm('Give room ${adminEsc(r.roomId)} a new Never Have I Ever prompt? Answers to the current one are cleared.');">
            <input type="hidden" name="roomId" value="${adminEsc(r.roomId)}">
            <button type="submit" class="remind-btn">New NHIE</button>
          </form>`
        : "";
      const renameBtn = r.roomId && !r.closed
        ? `<form method="POST" action="/rename-room?${secretQS}" style="margin-bottom:6px" data-cur="${adminEsc(r.roomName || "")}" onsubmit="var n = prompt('New display name for this room (leave blank to remove the name):', this.dataset.cur); if (n === null) return false; this.elements.name.value = n; var c = prompt('New room code too? Letters and numbers only. The old code keeps working. Leave blank to keep the current code:', n.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16)); if (c === null) return false; this.elements.code.value = c; return true;">
            <input type="hidden" name="roomId" value="${adminEsc(r.roomId)}">
            <input type="hidden" name="name" value="">
            <input type="hidden" name="code" value="">
            <button type="submit" class="remind-btn">Rename</button>
          </form>`
        : "";
      const locBtns = r.roomId && !r.closed
        ? r.people.filter((p) => p.who).map((p) => `<form method="POST" action="/set-location?${secretQS}" style="margin-bottom:6px" data-cur="${adminEsc(p.location || "")}" data-nm="${adminEsc(p.name)}" onsubmit="var l = prompt('City for ' + this.dataset.nm + ' (for example Palo Alto, CA):', this.dataset.cur); if (l === null || !l.trim()) return false; this.elements.location.value = l.trim(); return true;">
            <input type="hidden" name="roomId" value="${adminEsc(r.roomId)}">
            <input type="hidden" name="who" value="${adminEsc(p.who || "")}">
            <input type="hidden" name="location" value="">
            <button type="submit" class="remind-btn">Set ${adminEsc(p.name)}\u2019s city</button>
          </form>`).join("")
        : "";
      const pickBox = r.roomId
        ? `<label class="pick"><input type="checkbox" class="pick-box" value="${adminEsc(r.roomId)}" data-no="${r.roomNo || ""}" data-both="${bothIn ? 1 : 0}"${staleUnsent(r) ? ' data-stale7="1"' : ""}> Select</label>`
        : "";
      const action = pickBox + remind + renameBtn + nhieBtn + locBtns + closeBtn + (r.roomId
        ? `<form method="POST" action="/delete-room?${secretQS}" onsubmit="return confirm('Delete room ${adminEsc(r.roomId)}? This permanently erases its answers, comments, and photos. This cannot be undone.');">
            <input type="hidden" name="roomId" value="${adminEsc(r.roomId)}">
            <button type="submit" class="del-btn">Delete</button>
          </form>`
        : `<span class="muted">—</span>`);
      // Everything the search box looks at, in one lowercase string.
      const searchText = [
        r.roomNo ? "#" + r.roomNo : "", r.roomId || "original room", r.roomName || "",
        ...r.people.flatMap((p) => [p.name, p.location || "", p.tz || ""]),
        r.via || "", statusText, r.friend ? "make a friend" : "", r.closed ? "closed ended" : "", r.reported ? "reported" : "",
        r.invite && r.invite.via ? r.invite.via : "",
      ].join(" ").toLowerCase();
      return `<tr data-search="${adminEsc(searchText)}"${r.roomId && r.people.length === 0 && !r.friend ? ' class="unset-row"' : ""}>
        <td data-sort="${r.roomNo || 0}">${label}${r.roomName ? `<br><span class="muted">\u201c${adminEsc(r.roomName)}\u201d</span>` : ""}</td>
        <td data-sort="${status === "active" ? 4 : status === "both" ? 3 : status === "joined" ? 2 : 1}">${`<span class="pill pill-${status}">${statusText}</span>`}${flags}</td>
        <td data-sort="${r.createdAt ? Date.parse(r.createdAt) || 0 : 0}">${created}</td>
        <td data-sort="${adminEsc(r.people.map((p) => p.name).join(", ").toLowerCase())}">${people}${inviteLine}</td>
        <td class="where" data-sort="${adminEsc(r.people.map((p) => p.location || "").filter(Boolean).join(", ").toLowerCase())}">${where}</td>
        <td data-sort="${r.lastActive ? Date.parse(r.lastActive) || 0 : 0}">${active}</td>
        <td data-sort="${r.daysAnswered}">${r.daysAnswered}</td>
        <td data-sort="${r.pushCount}">${r.pushCount}</td>
        <td>${action}</td>
      </tr>`;
    })
    .join("");

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Nearune Admin</title>
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest?${secretQS}">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Nearune Admin">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
${ADMIN_HEAD}
<style>
  :root { color-scheme: light; --bg:#FBF3EC; --surface:#FFFFFF; --ink:#2B211B; --ink-soft:#8B7A6C; --line:#E8D9C8; --accent:#C1673B; }
  @media (prefers-color-scheme: dark) {
    :root { color-scheme: dark; --bg:#14171F; --surface:#1D2130; --ink:#F2EFE9; --ink-soft:#A9AAB8; --line:#2B3040; --accent:#E8B75A; }
  }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font-family:'Manrope',sans-serif; padding:32px 16px 80px; }
  .wrap { max-width:920px; margin:0 auto; }
  h1 { font-weight:800; font-size:1.4rem; margin:0 0 4px; }
  h2 { font-weight:800; font-size:1.05rem; margin:22px 0 10px; }
  table.funnel td:nth-child(n+2), table.funnel th:nth-child(n+2) { text-align:right; }
  .sub { color:var(--ink-soft); font-size:0.85rem; margin:0 0 24px; }
  table { width:100%; border-collapse:collapse; background:var(--surface); border:1px solid var(--line); border-radius:12px; overflow:hidden; font-size:0.85rem; }
  th, td { text-align:left; padding:10px 12px; border-bottom:1px solid var(--line); }
  th { color:var(--ink-soft); font-weight:600; font-size:0.75rem; text-transform:uppercase; letter-spacing:0.02em; }
  tr:last-child td { border-bottom:none; }
  .muted { color:var(--ink-soft); }
  .pill { display:inline-block; padding:2px 8px; border-radius:999px; font-size:0.72rem; font-weight:600; }
  .pill-active { background:#DCEFD9; color:#2F6B2A; }
  .pill-joined { background:#F5E6C8; color:#8A6A1E; }
  .pill-empty { background:var(--line); color:var(--ink-soft); }
  .pill-both { background:#1F7A4D; color:#FFFFFF; }
  .invline { margin-top:6px; font-size:0.78rem; line-height:1.45; color:var(--ink-soft); }
  .invline b { color:var(--ink); font-weight:700; }
  @media (prefers-color-scheme: dark) {
    .pill-active { background:#1E3A1B; color:#8FD98A; }
    .pill-joined { background:#3A2E12; color:#E8B75A; }
  }
  .head { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; }
  .refresh-btn { background:var(--surface); color:var(--accent); border:1px solid var(--line); border-radius:999px; padding:8px 16px; font-family:inherit; font-size:0.85rem; font-weight:700; cursor:pointer; white-space:nowrap; }
  .refresh-btn:active { opacity:0.6; }
  .updated { color:var(--ink-soft); font-size:0.75rem; margin:-16px 0 16px; }
  td.where { min-width:150px; }
  .tblwrap { overflow-x:auto; border-radius:12px; }
  .del-btn { background:none; border:1px solid var(--line); color:#B3442F; border-radius:8px; padding:4px 10px; font-size:0.78rem; font-family:inherit; font-weight:600; cursor:pointer; }
  .remind-btn { background:var(--accent); border:1px solid var(--accent); color:#fff; border-radius:8px; padding:4px 10px; font-size:0.78rem; font-family:inherit; font-weight:600; cursor:pointer; white-space:nowrap; }
  .notice { background:var(--surface); border:1px solid var(--line); border-radius:10px; padding:10px 14px; font-size:0.85rem; margin:0 0 16px; }
  .flag { color:#B3361F; font-weight:700; font-size:0.72rem; }
  .tabs { display:flex; gap:4px; background:var(--surface); border:1px solid var(--line); border-radius:999px; padding:3px; margin-left:auto; margin-right:10px; }
  .tabs a { padding:6px 14px; border-radius:999px; text-decoration:none; color:var(--ink-soft); font-weight:600; font-size:0.85rem; }
  .tabs a.on { background:var(--accent); color:#fff; }
  .nbar { background:var(--line); border-radius:6px; height:10px; overflow:hidden; }
  .nbar > div { background:var(--accent); height:100%; border-radius:6px; }
  table.nfun td:nth-child(4) { text-align:left; }
  tr.ngroup td { font-weight:700; font-size:0.72rem; text-transform:uppercase; letter-spacing:0.04em; color:var(--ink-soft); padding-top:14px; text-align:left !important; }
  .del-btn:hover { background:#B3442F; color:#fff; border-color:#B3442F; }
  th.sortable { cursor:pointer; user-select:none; white-space:nowrap; }
  th.sortable:hover { color:var(--ink); }
  th.sortable .arrow { display:inline-block; width:1em; color:var(--accent); }
  .bulk { position:sticky; top:0; z-index:5; background:var(--surface); border:1px solid var(--line); border-radius:12px; padding:12px 14px; margin:0 0 14px; font-size:0.85rem; }
  .bulk textarea { width:100%; min-height:44px; margin:6px 0; font-family:inherit; font-size:0.85rem; border:1px solid var(--line); border-radius:8px; padding:6px 8px; background:var(--bg); color:var(--ink); }
  .bulk .row { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
  .bulk #pick-count { font-weight:700; margin-right:auto; }
  .bulk #pick-msg { margin:6px 0 0; color:var(--ink-soft); }
  .bulk #bulk-del:disabled { opacity:0.4; cursor:default; }
  label.pick { display:block; margin-bottom:6px; font-size:0.78rem; color:var(--ink-soft); white-space:nowrap; cursor:pointer; }
  tr.picked td { background:rgba(179,68,47,0.08); }
  .searchbar { display:flex; align-items:center; gap:10px; margin:0 0 12px; }
  .searchbar input { flex:1; min-width:0; font-family:inherit; font-size:1rem; padding:10px 14px; border:1px solid var(--line); border-radius:999px; background:var(--surface); color:var(--ink); }
  .searchbar input::placeholder { color:var(--ink-soft); }
  .searchbar input:focus { outline:2px solid var(--accent); outline-offset:1px; }
  .searchbar #search-count { color:var(--ink-soft); font-size:0.8rem; white-space:nowrap; }
  body.searching:not(.show-unset) tr.unset-row { display:table-row; }
  tr.search-miss { display:none !important; }
  #search-empty { display:none; color:var(--ink-soft); font-size:0.85rem; margin:10px 2px; }
${ADMIN_THEME_CSS}
</style>
</head>
<body>
<div class="wrap">
  <div class="head">
    <h1>Rooms</h1>
    ${adminTabs("rooms", secretQS)}
    <button type="button" class="refresh-btn" id="refresh-btn">&#8635; Refresh</button>
  </div>
  <p class="sub">${rooms.length} room${rooms.length === 1 ? "" : "s"} total. No answer content or photos shown here.</p>
  <p class="updated" id="updated"></p>
  ${noticeHtml}

  ${groupsHtml(groups)}
  <h2>All rooms</h2>
  ${(() => {
    // Rooms where nobody finished setup (someone tapped "Invite your first
    // Nearune partner" and left). Hidden by default so real rooms stand out.
    const unset = rooms.filter((r) => r.roomId && r.people.length === 0 && !r.friend).length;
    return unset
      ? `<style>body:not(.show-unset) tr.unset-row { display: none; }</style>
  <p class="sub">${unset} room${unset === 1 ? "" : "s"} where nobody finished setup ${unset === 1 ? "is" : "are"} hidden. <a href="#" onclick="document.body.classList.toggle('show-unset'); this.textContent = document.body.classList.contains('show-unset') ? 'Hide them' : 'Show them'; return false;">Show them</a></p>`
      : "";
  })()}
  <form class="bulk" id="bulk-form" method="POST" action="/delete-selected?${secretQS}">
    <div><b>Select by room number</b> <span class="muted">(paste numbers like #23 #25 #30)</span></div>
    <textarea id="pick-nums" placeholder="#23 #25 #30"></textarea>
    <div class="row">
      <span id="pick-count">0 selected</span>
      <button type="button" class="remind-btn" id="pick-go">Select these</button>
      <button type="button" class="remind-btn" id="pick-stale">Select invite not sent, over 7 days</button>
      <button type="button" class="del-btn" id="pick-clear">Clear</button>
      <button type="submit" class="del-btn" id="bulk-del" disabled>Delete selected</button>
    </div>
    <p id="pick-msg"></p>
    <input type="hidden" name="count" value="0">
  </form>
  <div class="searchbar">
    <input type="search" id="room-search" placeholder="Search rooms: number, code, name, person, city" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Search rooms">
    <span id="search-count"></span>
  </div>
  <p id="search-empty">No rooms match.</p>
  <div class="tblwrap"><table>
    <thead><tr><th class="sortable" data-type="num">Room</th><th class="sortable" data-type="num">Status</th><th class="sortable" data-type="num">Created</th><th class="sortable" data-type="text">People</th><th class="sortable" data-type="text">Where</th><th class="sortable" data-type="num">Last active</th><th class="sortable" data-type="num">Days answered</th><th class="sortable" data-type="num">Push subs</th><th></th></tr></thead>
    <tbody id="rooms-body">${rows}</tbody>
  </table></div>
</div>
<script>
  (function () {
    document.getElementById("refresh-btn").addEventListener("click", function () {
      this.textContent = "Refreshing\u2026";
      location.reload();
    });
    var u = document.getElementById("updated");
    if (u) u.textContent = "Updated " + new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    // Search: type any part of a room number (#23), room code, room name, a
    // person's name or city. Several words must all match. Rooms where nobody
    // finished setup are normally hidden but show up here when they match.
    (function () {
      var box = document.getElementById("room-search");
      var body = document.getElementById("rooms-body");
      if (!box || !body) return;
      var countEl = document.getElementById("search-count");
      var emptyEl = document.getElementById("search-empty");
      function run() {
        var words = box.value.toLowerCase().split(/\s+/).filter(Boolean);
        var rows = body.querySelectorAll("tr");
        var shown = 0;
        document.body.classList.toggle("searching", words.length > 0);
        for (var i = 0; i < rows.length; i++) {
          var hay = rows[i].getAttribute("data-search") || "";
          var ok = true;
          for (var w = 0; w < words.length; w++) { if (hay.indexOf(words[w]) < 0) { ok = false; break; } }
          rows[i].classList.toggle("search-miss", !ok);
          if (ok) shown++;
        }
        countEl.textContent = words.length ? shown + " of " + rows.length : "";
        emptyEl.style.display = words.length && shown === 0 ? "block" : "none";
      }
      box.addEventListener("input", run);
      run();
    })();
    // Tap a column header to sort the rooms by it; tap again to flip the
    // order. Numbers and dates sort newest/biggest first on the first tap,
    // text A to Z. The choice is remembered on this device.
    (function () {
      var body = document.getElementById("rooms-body");
      if (!body) return;
      var ths = document.querySelectorAll("th.sortable");
      var cur = { col: -1, dir: 1 };
      try { var saved = JSON.parse(localStorage.getItem("adminRoomSort") || "null"); if (saved) cur = saved; } catch (e) {}
      function apply() {
        var rows = Array.prototype.slice.call(body.querySelectorAll("tr"));
        var th = ths[cur.col];
        if (!th) return;
        var colIdx = Array.prototype.indexOf.call(th.parentNode.children, th);
        var num = th.getAttribute("data-type") === "num";
        rows.sort(function (a, b) {
          var x = a.children[colIdx] ? a.children[colIdx].getAttribute("data-sort") || "" : "";
          var y = b.children[colIdx] ? b.children[colIdx].getAttribute("data-sort") || "" : "";
          var c = num ? (Number(x) || 0) - (Number(y) || 0) : x.localeCompare(y);
          return c * cur.dir;
        });
        for (var i = 0; i < rows.length; i++) body.appendChild(rows[i]);
        for (var j = 0; j < ths.length; j++) {
          var ar = ths[j].querySelector(".arrow");
          if (!ar) { ar = document.createElement("span"); ar.className = "arrow"; ths[j].appendChild(ar); }
          ar.textContent = j === cur.col ? (cur.dir > 0 ? " \u25b2" : " \u25bc") : "";
        }
      }
      for (var k = 0; k < ths.length; k++) {
        (function (k) {
          ths[k].addEventListener("click", function () {
            if (cur.col === k) cur.dir = -cur.dir;
            else { cur.col = k; cur.dir = ths[k].getAttribute("data-type") === "num" ? -1 : 1; }
            try { localStorage.setItem("adminRoomSort", JSON.stringify(cur)); } catch (e) {}
            apply();
          });
        })(k);
      }
      if (cur.col >= 0) apply();
    })();
    // Delete selected: tick rooms (or paste room numbers), then one confirm
    // that names how many rooms will go. The server backs each one up first.
    (function () {
      var form = document.getElementById("bulk-form");
      if (!form) return;
      var boxes = Array.prototype.slice.call(document.querySelectorAll("input.pick-box"));
      var countEl = document.getElementById("pick-count");
      var delBtn = document.getElementById("bulk-del");
      var msg = document.getElementById("pick-msg");
      function picked() { return boxes.filter(function (b) { return b.checked; }); }
      function update() {
        var p = picked();
        countEl.textContent = p.length + " selected";
        delBtn.disabled = p.length === 0;
        delBtn.textContent = p.length ? "Delete " + p.length + " selected" : "Delete selected";
        for (var i = 0; i < boxes.length; i++) {
          var tr = boxes[i].closest("tr");
          if (tr) tr.classList.toggle("picked", boxes[i].checked);
        }
      }
      for (var i = 0; i < boxes.length; i++) boxes[i].addEventListener("change", update);
      document.getElementById("pick-go").addEventListener("click", function () {
        var nums = (document.getElementById("pick-nums").value.match(/\\d+/g) || []);
        var seen = {}, missing = [], both = [], n = 0;
        for (var j = 0; j < nums.length; j++) {
          var no = String(Number(nums[j]));
          if (seen[no]) continue;
          seen[no] = 1;
          var hit = boxes.filter(function (b) { return b.getAttribute("data-no") === no; });
          if (!hit.length) { missing.push("#" + no); continue; }
          for (var h = 0; h < hit.length; h++) {
            if (!hit[h].checked) { hit[h].checked = true; n++; }
            if (hit[h].getAttribute("data-both") === "1") both.push("#" + no);
          }
        }
        update();
        var t = "Selected " + n + " room" + (n === 1 ? "" : "s") + " from the list.";
        if (missing.length) t += " Not found: " + missing.join(", ") + ".";
        if (both.length) t += " Both people are in: " + both.join(", ") + ". Untick them if you want to keep them.";
        msg.textContent = t;
      });
      document.getElementById("pick-stale").addEventListener("click", function () {
        var n = 0;
        for (var i = 0; i < boxes.length; i++) if (boxes[i].getAttribute("data-stale7") === "1" && !boxes[i].checked) { boxes[i].checked = true; n++; }
        update();
        msg.textContent = n ? "Selected " + n + " room" + (n === 1 ? "" : "s") + " waiting for their partner with the invite never sent, over 7 days old. Check the list, then tap Delete selected." : "No rooms waiting with the invite unsent for over 7 days.";
      });
      document.getElementById("pick-clear").addEventListener("click", function () {
        for (var i = 0; i < boxes.length; i++) boxes[i].checked = false;
        msg.textContent = "";
        update();
      });
      form.addEventListener("submit", function (e) {
        var p = picked();
        if (!p.length) { e.preventDefault(); return; }
        var list = p.map(function (b) { return b.getAttribute("data-no") ? "#" + b.getAttribute("data-no") : b.value; });
        var ok = confirm("Delete " + p.length + " room" + (p.length === 1 ? "" : "s") + "?\\n\\nEach room is backed up first, then its answers, comments and photos are erased. This cannot be undone.\\n\\n" + list.join(", "));
        if (!ok) { e.preventDefault(); return; }
        var old = form.querySelectorAll("input[name=roomId]");
        for (var i = 0; i < old.length; i++) old[i].remove();
        for (var k = 0; k < p.length; k++) {
          var inp = document.createElement("input");
          inp.type = "hidden"; inp.name = "roomId"; inp.value = p[k].value;
          form.appendChild(inp);
        }
        form.elements.count.value = String(p.length);
        delBtn.disabled = true;
        delBtn.textContent = "Deleting " + p.length + "\u2026";
      });
      update();
    })();
    // Show creation times in this device's own time zone.
    var els = document.querySelectorAll(".local-time");
    for (var i = 0; i < els.length; i++) {
      var d = new Date(els[i].getAttribute("data-ts"));
      if (!isNaN(d.getTime())) els[i].textContent = d.toLocaleString([], { month: "numeric", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
    }
  })();
</script>
${ADMIN_PTR}
</body>
</html>`;
}
