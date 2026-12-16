// Vicini: comments under each answer, from anyone in the group who has
// answered that day. Kept as long as the answers (60 days).
import { screenText } from "./moderation";
import { rateLimit } from "./rate-limit";
import { localizeSaid } from "./circle-lang";
import { currentDay, type Group, type Member } from "./circle";
import { isBlocked } from "./circle-media";
import { HttpErr, notPaused, post, readBody, type Ctx, type Result } from "./circle-http";

export type Comment = { id: string; by: string; text: string; at: string };
/** day -> whose answer -> comments */
export type Comments = Record<string, Record<string, Comment[]>>;
const MAX = 50;

/** The day's comments for one reader, by whose answer they're on. Only for someone who has answered. */
export async function commentsView(g: Group, me: Member, day: string) {
  const all = Object.entries(g.comments?.[day] || {}).filter(([mid]) => g.members[mid] && !isBlocked(me, mid)).flatMap(([on, list]) => list.filter((x) => g.members[x.by] && !isBlocked(me, x.by)).map((x) => ({ ...x, on })));
  const t = await localizeSaid(me.lang || "en", all.map((x) => ({ mid: x.by, text: x.text })), (m) => g.members[m]?.lang || "en", me.id);
  const by: Record<string, any[]> = {};
  all.forEach((x, i) => (by[x.on] ||= []).push({ id: x.id, mid: x.by, name: g.members[x.by].name, text: x.text, at: x.at, tr: t.trs[i] }));
  return { by, pending: t.pending };
}
export function forgetComments(g: Group, mid: string) {
  for (const day of Object.values(g.comments || {})) {
    delete day[mid];
    for (const on of Object.keys(day)) { day[on] = day[on].filter((x) => x.by !== mid); if (!day[on].length) delete day[on]; }
  }
}
/** Comments go when their day's answers do. */
export function trimComments(g: Group) {
  for (const day of Object.keys(g.comments || {})) if (!g.answers[day] || !Object.keys(g.comments![day]).length) delete g.comments![day];
}

export const COMMENT_ACTIONS = "comment|comment-delete";

export async function commentAction(c: Ctx): Promise<Result> {
  if (post(c, "comment")) {
    notPaused(c);
    const b = await readBody(c.req), on = String(b.who || ""), text = typeof b.text === "string" ? b.text.trim().slice(0, 300) : "";
    if (!text) throw new HttpErr(400, "Write your comment first.");
    if (!rateLimit("circle-comment:" + c.id + ":" + c.me.id, 100, 3600000)) throw new HttpErr(429, "Too many tries. Wait a little and try again.");
    // Same as Nearune between people who know each other: warn, then let them decide.
    const word = screenText(text);
    if (word && b.confirmed !== true) throw new HttpErr(409, "That might come across as hurtful. Post it anyway?", { confirm: true });
    await c.change((g, me) => {
      const day = currentDay(g), today = g.answers[day] || {};
      if (!today[me.id]) throw new HttpErr(403, "Answer today's question first.");
      if (!Object.hasOwn(g.members, on) || !today[on] || isBlocked(me, on)) throw new HttpErr(404, "That answer isn't there any more.");
      const list = (((g.comments ||= {})[day] ||= {})[on] ||= []);
      if (list.length >= MAX) throw new HttpErr(409, "That's all the comments this answer can hold.");
      list.push({ id: crypto.randomUUID().slice(0, 8), by: me.id, text, at: new Date().toISOString() });
    });
    if (word) console.log("[circle-moderation] id=" + c.id + " comment posted after a wording warning");
    return "view";
  }
  // Yours, or one under your own answer.
  if (post(c, "comment-delete")) {
    const id = (await readBody(c.req)).id;
    await c.change((g, me) => {
      for (const day of Object.values(g.comments || {})) for (const on of Object.keys(day)) {
        day[on] = day[on].filter((x) => x.id !== id || (x.by !== me.id && on !== me.id));
        if (!day[on].length) delete day[on];
      }
    });
    return "view";
  }
  return null;
}
