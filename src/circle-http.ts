// Vicini: small pieces shared by the group routes (src/circle*.ts).
import type { Group, Member } from "./circle";

/** An answer the app shows as is: a plain English sentence (the phone translates it). */
export class HttpErr extends Error { constructor(public status: number, msg: string, public extra: any = {}) { super(msg); } }

/** What a feature file gets for one request. The member's key is already checked. */
export type Ctx = {
  id: string; action: string; req: Request; url: URL; g: Group; me: Member; paused: boolean; origin: string;
  /** Changes the group, one request at a time. The key is checked again inside. */
  change: <T>(fn: (g: Group, me: Member) => T | Promise<T>) => Promise<T>;
};
/** "view" = answer with the refreshed group. null = not one of this file's actions. */
export type Result = Response | "view" | null;

export async function readBody(req: Request): Promise<any> {
  try { return (await req.json()) || {}; } catch { return {}; }
}
export const post = (c: Ctx, action: string) => c.action === action && c.req.method === "POST";
export const get = (c: Ctx, action: string) => c.action === action && c.req.method === "GET";
/** A feature's own answer (not the whole group). */
export const ok = (body: unknown) => Response.json(body, { headers: { "cache-control": "no-store" } });
export function notPaused(c: Ctx) {
  if (c.paused) throw new HttpErr(402, "The group is paused until someone pays for this month's group pass.", { paused: true });
}
