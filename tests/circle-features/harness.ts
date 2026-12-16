// Simulated phones for Vicini's group routes. Everything runs on local files in
// a throwaway folder, and every outside service is faked: nothing leaves the PC.
import { mock } from "bun:test";
import { generateKeyPairSync } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.chdir(mkdtempSync(join(tmpdir(), "vicini-test-")));
// The storage test brings its own stand-in for S3 on this PC; anything else is dropped.
const ownS3 = /^http:\/\/127\.0\.0\.1:/.test(process.env.S3_ENDPOINT || "");
for (const k of Object.keys(process.env)) if (!(ownS3 && k.startsWith("S3_")) && /^(S3_|SLACK_|APNS_|APPLE_|FIREBASE|VICINI_|ELEVENLABS|VAPID|TMDB)/.test(k)) delete process.env[k];
process.env.GROUP_ROOMS = "on";
process.env.ANTHROPIC_API_KEY = "test";
process.env.ELEVENLABS_API_KEY = "test";
process.env.SLACK_ALERTS_WEBHOOK_URL = "https://slack.test/alerts";

// Throwaway keys, so pushes are really signed and go to the fake Apple and Google below.
const pem = (k: any) => k.privateKey.export({ type: "pkcs8", format: "pem" }) as string;
Object.assign(process.env, { APNS_KEY_ID: "K", APNS_TEAM_ID: "T", APNS_PRIVATE_KEY: pem(generateKeyPairSync("ec", { namedCurve: "P-256" })) });
process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({ project_id: "p", client_email: "e@test", private_key: pem(generateKeyPairSync("rsa", { modulusLength: 2048 })), token_uri: "https://oauth.test/token" });
process.env.SLACK_WEBHOOK_URL = "https://slack.test/news";
export type Push = { kind: "apns" | "fcm"; token: string; topic?: string; title?: string; body?: string; badge?: number; url?: string; channel?: string };
export const pushes: Push[] = [];
export const gone = new Set<string>(); // phones that removed the app
mock.module("node:http2", () => ({ default: { connect: () => ({
  on() {}, close() {},
  request(h: any) {
    const ev: Record<string, (x?: any) => void> = {};
    return { setEncoding() {}, on(n: string, f: any) { ev[n] = f; }, end(b: string) {
      const p = JSON.parse(b), token = h[":path"].split("/").pop(), dead = gone.has(token);
      if (!dead) pushes.push({ kind: "apns", token, topic: h["apns-topic"], title: p.aps.alert?.title, body: p.aps.alert?.body, badge: p.aps.badge, url: p.url });
      queueMicrotask(() => { ev.response({ ":status": dead ? 410 : 200 }); if (dead) ev.data('{"reason":"Unregistered"}'); ev.end(); });
    } };
  },
}) } }));

/** The fake ElevenLabs: voices that exist, their labels, and what was read aloud. */
export const eleven = { down: false, voices: new Map<string, string>(), read: [] as { voice: string; text: string }[], n: 0 };
export const net = { asked: "", verdict: "OK", checks: 0, slack: [] as string[], news: [] as string[], translate: true, storyDelay: 0, songs: 0 };
const news = (q: string) => '<?xml version="1.0"?><rss><channel><item><title>Duck elected honorary mayor of ' + q.split(",")[0].replace(/"/g, "").trim() + ' after parade - Test Times</title><link>https://news.test/duck</link><pubDate>' + new Date().toUTCString() + '</pubDate><source url="https://news.test">Test Times</source></item></channel></rss>';
globalThis.fetch = (async (u: any, o: any) => {
  const url = new URL(String(u?.url || u));
  const at = (s: string) => url.href.includes(s);
  if (at("api.elevenlabs.io")) {
    const p = url.pathname.split("/");
    if (eleven.down) return new Response("busy", { status: 503 });
    if (at("/voices/add")) { const id = "own" + ++eleven.n; eleven.voices.set(id, String(o.body.get("name"))); return Response.json({ voice_id: id }); }
    if (o?.method === "DELETE") { eleven.voices.delete(p[3]); return Response.json({}); }
    if (at("/text-to-speech/")) { eleven.read.push({ voice: p[3], text: JSON.parse(o.body).text }); return new Response(new Uint8Array(900)); }
    return Response.json({ voices: [{ voice_id: "stock", name: "S", category: "premade", labels: { gender: "female" } }] });
  }
  if (at("oauth.test")) return Response.json({ access_token: "x" });
  if (at("fcm.googleapis.com")) {
    const m = JSON.parse(o.body).message;
    if (gone.has(m.token)) return new Response("UNREGISTERED token", { status: 404 });
    pushes.push({ kind: "fcm", token: m.token, title: m.notification.title, body: m.notification.body, url: m.data?.url, channel: m.android.notification.channel_id });
    return Response.json({ name: "ok" });
  }
  if (at("slack.test")) { (at("/alerts") ? net.slack : net.news).push(JSON.parse(o.body).text); return new Response("ok"); }
  if (at("geocoding-api")) {
    const name = url.searchParams.get("name") || "", lisbon = /lisbon/i.test(name);
    return Response.json({ results: [{ name: name.split(",")[0], latitude: 37.5, longitude: -122.3, country: lisbon ? "Portugal" : "United States", country_code: lisbon ? "PT" : "US", admin1: lisbon ? "Lisbon" : "California", timezone: lisbon ? "Europe/Lisbon" : "America/Los_Angeles", feature_code: "PPL", population: 100000 }] });
  }
  if (at("anthropic")) {
    net.asked += o.body;
    const b = JSON.parse(o.body), sys = JSON.stringify(b.system || "");
    if (sys.includes("content-safety screen")) { net.checks++; return Response.json({ content: [{ text: net.verdict }] }); }
    if (sys.includes("on-screen wording")) { const lines = JSON.parse(b.messages[0].content.split("Lines:\n")[1]); return Response.json({ content: [{ text: JSON.stringify(lines.map((x: string) => "T " + x)) }] }); }
    return Response.json({ content: [{ text: "1" }] });
  }
  if (at("translate")) {
    if (!net.translate) throw new Error("down");
    const q = url.searchParams.get("q") || "", tl = url.searchParams.get("tl") || "";
    return Response.json([[["[" + tl + "] " + q, q]], null, "en"]);
  }
  if (at("news.google.com")) { if (net.storyDelay) await new Promise((r) => setTimeout(r, net.storyDelay)); return new Response(news(url.searchParams.get("q") || ""), { headers: { "content-type": "application/rss+xml" } }); }
  if (at("applemarketingtools")) { net.songs++; return Response.json({ feed: { results: Array.from({ length: 10 }, (_, i) => ({ name: "Song " + (i + 1), artistName: "Artist", url: "https://music.apple.com/us/album/x/1?i=" + (i + 1), artworkUrl100: "https://art.test/a.jpg" })) } }); }
  if (at("itunes.apple.com")) return Response.json({ feed: { entry: Array.from({ length: 5 }, (_, i) => ({ "im:name": { label: "Movie " + (i + 1) }, link: [], "im:image": [] })) } });
  if (at("news.test")) return new Response("<html><body>A long free story about a duck.</body></html>");
  throw new Error("blocked in tests: " + url.host);
}) as any;

const { handleCircle } = await import("../../src/circle");
export type Phone = { id: string; mid: string; key: string };
export async function call(method: string, path: string, body?: any, phone?: Phone, headers: Record<string, string> = {}): Promise<Response> {
  const form = body instanceof FormData;
  const req = new Request("https://nearune.test" + path, { method, body: body === undefined ? undefined : form ? body : JSON.stringify(body), headers: { ...(form || body === undefined ? {} : { "content-type": "application/json" }), ...(phone ? { "x-circle-key": phone.key } : {}), ...headers } });
  const r = await handleCircle(req, new URL(req.url));
  if (!r) throw new Error("not a Vicini address: " + path);
  return r;
}
/** One action in the phone's group. */
export async function act(p: Phone, action: string, body?: any, method = "POST"): Promise<{ status: number; d: any }> {
  const r = await call(method, "/circle/api/g/" + p.id + "/" + action, method === "GET" ? undefined : body ?? {}, p);
  return { status: r.status, d: await r.json() };
}
export const state = async (p: Phone) => (await act(p, "state", undefined, "GET")).d;
export async function makeGroup(names: string[], groupType = "friends", langs: string[] = [], cities: string[] = []): Promise<Phone[]> {
  const c: any = await (await call("POST", "/circle/api/create", { groupType, groupName: "Test crew", memberName: names[0], location: cities[0] || "San Mateo, CA, US", lang: langs[0] })).json();
  const out: Phone[] = [{ id: c.id, mid: c.mid, key: c.mid + ":" + c.secret }];
  const token = (await state(out[0])).invite.split("/j/")[1];
  for (let i = 1; i < names.length; i++) out.push(await joinGroup(c.id, token, names[i], langs[i], cities[i]));
  return out;
}
export async function joinGroup(id: string, token: string, memberName: string, lang?: string, location = "San Mateo, CA, US"): Promise<Phone> {
  const j: any = await (await call("POST", "/circle/api/g/" + id + "/join", { token, memberName, location, lang })).json();
  if (!j.mid) throw new Error("join failed: " + JSON.stringify(j));
  return { id, mid: j.mid, key: j.mid + ":" + j.secret };
}
export const jpeg = (fill = 1, size = 1000) => { const b = Buffer.alloc(size, fill); b[0] = 0xff; b[1] = 0xd8; b[2] = 0xff; return b; };
export const dataUrl = (b: Buffer) => "data:image/jpeg;base64," + b.toString("base64");
export const member = (s: any, p: Phone) => s.members.find((m: any) => m.id === p.mid);
