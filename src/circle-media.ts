// Vicini: one shared photo or video per member, one link per member, and
// reporting or blocking someone. Adapted from Nearune's two-person routes in
// server.ts (photo-upload, video-upload, link-share, report, block).
import { tmpdir } from "node:os";
import { join } from "node:path";
import { groupFileKey, localGroupFilePath, s3, useS3 } from "./storage";
import { moderateContentDetail, type ModerationDetail } from "./ai";
import { rateLimit } from "./rate-limit";
import { HttpErr, get, notPaused, post, readBody, type Ctx, type Result } from "./circle-http";
import { alertSlack, slackSafe } from "./circle-notify";
import { demoPicture } from "./circle-demo";
import { eraseFile, keepFile } from "./circle-cleanup";
import type { Group, Member } from "./circle";

export type Share = { at: string; kind?: "video"; type?: string; v?: number; caption?: string; demo?: number };
export type LinkShare = { url: string; note?: string; at: string };
export type Report = { by: string; about: string; kind: string; reason: string; note?: string; at: string };

const HOUR = 3600000;
// The safety check can't look at anything bigger (ai.ts), so neither do we.
const MAX_PHOTO = 4 * 1024 * 1024;
const MAX_VIDEO = 60 * 1024 * 1024;

// ---- files ----------------------------------------------------------------

export async function putFile(gid: string, name: string, bytes: Uint8Array, type: string): Promise<void> {
  await keepFile(gid, name);
  if (useS3 && s3) await s3.file(groupFileKey(gid, name)).write(bytes, { type });
  else await Bun.write(localGroupFilePath(gid, name), bytes);
}
export function groupFile(gid: string, name: string): any {
  return useS3 && s3 ? s3.file(groupFileKey(gid, name)) : Bun.file(localGroupFilePath(gid, name));
}
export const dropFile = eraseFile;
export const photoName = (mid: string) => "photo-" + mid + ".jpg";
export const videoName = (mid: string) => "video-" + mid;

/** Everything this member shared, gone from storage. */
export async function deleteMemberFiles(gid: string, mid: string, more: string[] = []): Promise<void> {
  for (const n of [photoName(mid), videoName(mid), ...more]) {
    await dropFile(gid, n);
  }
}

/** Sends a stored file, in pieces when asked: iPhones won't play a video otherwise. */
export async function sendFile(req: Request, gid: string, name: string, type: string): Promise<Response> {
  const f = groupFile(gid, name);
  if (!(await f.exists())) throw new HttpErr(404, "Not found");
  const size: number = useS3 && s3 ? (await f.stat()).size : f.size;
  const headers: Record<string, string> = { "content-type": type, "accept-ranges": "bytes", "cache-control": "private, max-age=31536000, immutable" };
  const m = (req.headers.get("range") || "").match(/^bytes=(\d*)-(\d*)$/);
  if (m && (m[1] || m[2])) {
    const start = m[1] ? parseInt(m[1], 10) : Math.max(0, size - parseInt(m[2], 10));
    const end = Math.min(m[1] && m[2] ? parseInt(m[2], 10) : size - 1, size - 1);
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { "content-range": "bytes */" + size } });
    return new Response(await f.slice(start, end + 1).arrayBuffer(), { status: 206, headers: { ...headers, "content-range": "bytes " + start + "-" + end + "/" + size, "content-length": String(end - start + 1) } });
  }
  return new Response(await f.arrayBuffer(), { headers: { ...headers, "content-length": String(size) } });
}

// ---- safety check ---------------------------------------------------------

/** Nothing is saved unless the check says it's fine. */
export async function mustBeOk(c: Ctx, kind: string, d: ModerationDetail): Promise<void> {
  if (d.verdict === "ok") return;
  if (d.verdict === "unavailable") throw new HttpErr(503, "We couldn't check that just now, so it wasn't shared. Try again in a minute.");
  alertSlack(":octagonal_sign: Vicini: blocked a " + (d.part === "text" ? "note" : "picture") + " (" + kind + ", " + (d.why || "other") + ") in group " + slackSafe(c.g.name) + " (" + c.id + ").", "content-block");
  throw new HttpErr(422, d.part === "text" ? "That wording can't be shared. Change it and try again." : "That picture can't be shared. Try a different one.", { inappropriate: true, part: d.part || "image", why: d.why || "other" });
}

export function jpegFrom(dataUrl: unknown, max = MAX_PHOTO): Uint8Array {
  const m = typeof dataUrl === "string" ? dataUrl.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/) : null;
  const bytes = m ? new Uint8Array(Buffer.from(m[1], "base64")) : new Uint8Array();
  return checkJpeg(bytes, max);
}
function checkJpeg(bytes: Uint8Array, max = MAX_PHOTO): Uint8Array {
  if (bytes.length < 200 || bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new HttpErr(400, "That picture couldn't be read. Try a different one.");
  if (bytes.length > max) throw new HttpErr(413, "That picture is too big. Try a smaller one.", { tooLarge: true });
  return bytes;
}
const captionOf = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 200) : "");
function limitUploads(c: Ctx) {
  if (!rateLimit("circle-photo:" + c.id, 30, HOUR)) throw new HttpErr(429, "That's a lot of sharing at once. Try again in an hour.");
}

// ---- what each person may see ----------------------------------------------

export const isBlocked = (me: Member, mid: string) => !!me.blocked?.includes(mid);

/** The shared photo, video and link of one member, as `me` sees them. */
export function shareView(m: Member, me: Member) {
  const hidden = isBlocked(me, m.id), s = hidden ? undefined : m.share;
  return {
    blocked: hidden,
    photoAt: s?.at || null, photoCaption: s?.caption || null, photoKind: s ? s.kind || "photo" : null, videoV: s?.v || null,
    link: hidden || !m.link ? null : m.link,
  };
}
/** Someone left: nobody keeps them on a blocked list. */
export function forgetMember(g: Group, mid: string) {
  for (const m of Object.values(g.members)) if (m.blocked) { m.blocked = m.blocked.filter((x) => x !== mid); if (!m.blocked.length) delete m.blocked; }
}

const REASONS: Record<string, string> = { spam: "Spam or scam", abuse: "Rude, hateful or sexual", fake: "Fake profile or lying about who they are", minor: "Seems to be under 18", other: "Something else" };
const KINDS = ["photo", "video", "link", "answer", "comment", "voice", "puzzle", "person"];

// ---- requests ---------------------------------------------------------------

export const MEDIA_ACTIONS = "photo-upload|photo-caption|photo-delete|photo|video-upload|video|link-share|link-delete|report|block";

export async function mediaAction(c: Ctx): Promise<Result> {
  if (get(c, "photo") || get(c, "video")) {
    const m = c.g.members[c.url.searchParams.get("who") || ""];
    if (!m?.share || isBlocked(c.me, m.id) || (c.action === "video" && m.share.kind !== "video")) throw new HttpErr(404, "Not found");
    if (m.share.demo !== undefined) return demoPicture("photo", m.share.demo);
    return c.action === "photo" ? sendFile(c.req, c.id, photoName(m.id), "image/jpeg") : sendFile(c.req, c.id, videoName(m.id), m.share.type || "video/mp4");
  }

  if (post(c, "photo-upload")) {
    notPaused(c); limitUploads(c);
    const b = await readBody(c.req);
    const bytes = jpegFrom(b.dataUrl), caption = captionOf(b.caption);
    await mustBeOk(c, "photo", await moderateContentDetail({ image: bytes, text: caption }));
    await c.change(async (_g, me) => {
      await putFile(c.id, photoName(me.id), bytes, "image/jpeg");
      me.share = { at: new Date().toISOString(), ...(caption ? { caption } : {}) };
      await dropFile(c.id, videoName(me.id)).catch(() => {});
    });
    console.log("[circle] photo shared id=" + c.id);
    return "view";
  }

  // A form: the video, plus up to 3 stills the phone took from it. Every still
  // and the comment are checked; the first still becomes the thumbnail.
  if (post(c, "video-upload")) {
    notPaused(c); limitUploads(c);
    let form: FormData;
    try { form = (await c.req.formData()) as unknown as FormData; } catch { throw new HttpErr(400, "That video couldn't be read. Try a different one."); }
    const video = form.get("video") as unknown;
    if (!(video instanceof Blob) || video.size < 1000) throw new HttpErr(400, "That video couldn't be read. Try a different one.");
    const type = String(video.type || "video/mp4").split(";")[0];
    if (!/^video\/[a-z0-9.+-]+$/i.test(type)) throw new HttpErr(400, "That video couldn't be read. Try a different one.");
    if (video.size > MAX_VIDEO) throw new HttpErr(413, "That video is too big. Try a shorter one.", { tooLarge: true });
    const stills: Uint8Array[] = [];
    for (const f of (form.getAll("frame") as unknown[]).slice(0, 3)) if (f instanceof Blob) stills.push(checkJpeg(new Uint8Array(await f.arrayBuffer())));
    // The app streams the video from disk, which can carry only one file: its stills come as text.
    for (const k of ["still0", "still1", "still2"]) { const v = form.get(k) as unknown; if (typeof v === "string" && v && stills.length < 3) stills.push(jpegFrom(v)); }
    if (!stills.length) throw new HttpErr(400, "That video couldn't be read. Try a different one.");
    const caption = captionOf(form.get("caption"));
    for (let i = 0; i < stills.length; i++) await mustBeOk(c, "video", await moderateContentDetail({ image: stills[i], text: i ? "" : caption }));
    const bytes = new Uint8Array(await video.arrayBuffer()), at = new Date().toISOString();
    await c.change(async (_g, me) => {
      await putFile(c.id, videoName(me.id), bytes, type);
      await putFile(c.id, photoName(me.id), stills[0], "image/jpeg");
      me.share = { at, kind: "video", type, ...(caption ? { caption } : {}) };
    });
    console.log("[circle] video shared id=" + c.id);
    // In the background: the original plays meanwhile on phones that can.
    convertVideo(c, at, bytes).catch((e) => console.log("[circle-video] convert failed: " + (e?.message || e)));
    return "view";
  }

  if (post(c, "photo-caption")) {
    notPaused(c);
    const caption = captionOf((await readBody(c.req)).caption);
    if (caption) await mustBeOk(c, "comment", await moderateContentDetail({ text: caption }));
    await c.change((_g, me) => { if (me.share) { if (caption) me.share.caption = caption; else delete me.share.caption; } });
    return "view";
  }

  if (post(c, "photo-delete")) {
    await c.change(async (_g, me) => { await deleteMemberFiles(c.id, me.id); delete me.share; });
    return "view";
  }

  if (post(c, "link-share")) {
    notPaused(c);
    if (!rateLimit("circle-link:" + c.id, 30, HOUR)) throw new HttpErr(429, "That's a lot of sharing at once. Try again in an hour.");
    const b = await readBody(c.req);
    let raw = typeof b.url === "string" ? b.url.trim() : "";
    if (raw && !/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = "https://" + raw;
    let u: URL | null = null;
    try { u = new URL(raw); } catch {}
    if (!u || !/^https?:$/.test(u.protocol) || !u.hostname.includes(".") || raw.length > 600) throw new HttpErr(400, "That doesn't look like a link. Copy it again and paste it here.");
    const url = u.toString(), note = captionOf(b.note);
    await mustBeOk(c, "link", await moderateContentDetail({ text: (note ? note + "\n" : "") + "Link: " + url }));
    await c.change((_g, me) => { me.link = { url, at: new Date().toISOString(), ...(note ? { note } : {}) }; });
    return "view";
  }
  if (post(c, "link-delete")) { await c.change((_g, me) => { delete me.link; }); return "view"; }

  if (post(c, "report")) {
    if (!rateLimit("circle-report:" + c.id + ":" + c.me.id, 20, HOUR)) throw new HttpErr(429, "Too many tries. Wait a little and try again.");
    const b = await readBody(c.req), about = String(b.who || "");
    if (!Object.hasOwn(c.g.members, about) || about === c.me.id) throw new HttpErr(400, "That person isn't in the group.");
    const kind = KINDS.includes(b.kind) ? b.kind : "person", reason = typeof b.reason === "string" && Object.hasOwn(REASONS, b.reason) ? b.reason : "other";
    const note = typeof b.note === "string" ? b.note.trim().slice(0, 300) : "";
    await c.change((g, me) => { g.reports = [...(g.reports || []), { by: me.id, about, kind, reason, at: new Date().toISOString(), ...(note ? { note } : {}) }].slice(-50); });
    alertSlack(":triangular_flag_on_post: Vicini: " + slackSafe(c.me.name) + " reported " + slackSafe(c.g.members[about].name) + "'s " + (kind === "person" ? "behavior" : kind) + " in group " + slackSafe(c.g.name) + " (" + c.id + "): " + REASONS[reason] + (note ? ". Note: " + slackSafe(note.slice(0, 60)) : ""), "report");
    return "view";
  }

  // Hides everything from that person, on this member's screens only.
  if (post(c, "block")) {
    const b = await readBody(c.req), who = String(b.who || "");
    if (typeof b.blocked !== "boolean") throw new HttpErr(400, "Try that again.");
    await c.change((g, me) => {
      if (!Object.hasOwn(g.members, who) || who === me.id) throw new HttpErr(400, "That person isn't in the group.");
      const rest = (me.blocked || []).filter((x) => x !== who);
      if (b.blocked) rest.push(who);
      if (rest.length) me.blocked = rest; else delete me.blocked;
    });
    return "view";
  }
  return null;
}

// H.264 + AAC in an MP4, the one format every iPhone and Android plays. Same
// ffmpeg settings as convertSharedVideo in server.ts. Swapped in only if the
// member hasn't shared something else, or left, in the meantime.
async function convertVideo(c: Ctx, at: string, bytes: Uint8Array): Promise<void> {
  const ff = Bun.which("ffmpeg");
  if (!ff) { console.log("[circle-video] ffmpeg not installed: video kept as uploaded"); return; }
  const base = join(tmpdir(), "vicini-" + crypto.randomUUID()), inPath = base + "-in", outPath = base + "-out.mp4";
  try {
    await Bun.write(inPath, bytes);
    const proc = Bun.spawn([ff, "-y", "-loglevel", "error", "-i", inPath, "-t", "61",
      "-vf", "scale='min(1280,iw)':'min(1280,ih)':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", outPath], { stdout: "ignore", stderr: "ignore" });
    const killer = setTimeout(() => { try { proc.kill(); } catch {} }, 240000);
    const code = await proc.exited;
    clearTimeout(killer);
    if (code !== 0) { console.log("[circle-video] ffmpeg exit " + code); return; }
    const out = new Uint8Array(await Bun.file(outPath).arrayBuffer());
    if (out.length < 1000) return;
    await c.change(async (_g, me) => {
      if (me.share?.kind !== "video" || me.share.at !== at) return;
      await putFile(c.id, videoName(me.id), out, "video/mp4");
      me.share.type = "video/mp4"; me.share.v = Date.now();
    });
    console.log("[circle-video] converted id=" + c.id);
  } finally {
    for (const p of [inPath, outPath]) try { await Bun.file(p).delete(); } catch {}
  }
}
