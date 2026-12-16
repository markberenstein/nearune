// Vicini's link preview: what Messages, WhatsApp and the rest show for an
// invite link. The three rings, the name Vicini, and the group's name.
import { join } from "node:path";
import { cardCanDraw, drawCard } from "./og-invite";

const esc = (s: string) => String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const LINE = "One question a day, for your whole circle";

/** The app icon's rings (two white, one gold), drawn in its own 532-wide box. */
export const RINGS = '<g fill="none" stroke-width="35"><circle cx="266" cy="164" r="146.5" stroke="#FFFFFF"/><circle cx="368" cy="341" r="146.5" stroke="#FFD166"/><circle cx="164" cy="341" r="146.5" stroke="#FFFFFF"/></g>';

export type Invite = { name: string; from: string };
export function cardSvg(inv: Invite | null): string {
  // A name the card's font can't draw (Hindi, emoji) is left to the title under the picture.
  const name = inv && cardCanDraw(inv.name) ? inv.name : "", from = inv && cardCanDraw(inv.from) ? inv.from : "";
  const big = name ? "Join " + name : inv ? "You're invited" : "Vicini", size = big.length > 30 ? 46 : big.length > 20 ? 58 : 76;
  const top = inv ? (from ? from + " invited you" : "An invitation") : "by Nearune";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs><linearGradient id="n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0B1230"/><stop offset="1" stop-color="#2A3379"/></linearGradient></defs>
  <rect width="1200" height="630" fill="url(#n)"/>
  <g transform="translate(80 72) scale(0.2)">${RINGS}</g>
  <text x="212" y="146" font-family="Manrope" font-weight="800" font-size="60" fill="#FFFFFF">Vicini</text>
  <text x="80" y="330" font-family="Manrope" font-weight="600" font-size="36" fill="#FFD166">${esc(top)}</text>
  <text x="80" y="${330 + size + 20}" font-family="Manrope" font-weight="800" font-size="${size}" fill="#FFFFFF">${esc(big)}</text>
  <text x="80" y="560" font-family="Manrope" font-weight="600" font-size="32" fill="#E8ECF8">${LINE}</text>
</svg>`;
}

const drawn = new Map<string, Uint8Array>();
export async function circleCard(inv: Invite | null): Promise<Response> {
  const key = JSON.stringify(inv);
  let png = drawn.get(key) || null;
  if (!png) {
    png = await drawCard(cardSvg(inv));
    if (!png) return circleIcon();
    if (drawn.size > 300) drawn.clear();
    drawn.set(key, png);
  }
  return new Response(png as any, { headers: { "content-type": "image/png", "cache-control": "public, max-age=3600" } });
}
export function circleIcon(): Response {
  return new Response(Bun.file(join(import.meta.dir, "vicini-demo", "icon.png")), { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } });
}

/** The tags a chat app reads to draw the card, and the icon for the browser. */
export function linkPreview(origin: string, inv: (Invite & { id: string; token: string }) | null): string {
  const title = inv ? "Join " + inv.name + " on Vicini" : "Vicini by Nearune";
  const about = inv ? (inv.from ? inv.from + " invited you. " : "") + LINE + "." : LINE + ".";
  const img = origin + "/circle/card" + (inv ? "/" + inv.id + "/" + inv.token : "") + ".png";
  const tag = (p: string, v: string) => '<meta property="' + p + '" content="' + esc(v) + '">';
  return [
    tag("og:site_name", "Vicini"), tag("og:type", "website"), tag("og:title", title), tag("og:description", about),
    tag("og:image", img), tag("og:image:width", "1200"), tag("og:image:height", "630"), tag("og:image:alt", title),
    '<meta name="twitter:card" content="summary_large_image">', '<meta name="apple-mobile-web-app-title" content="Vicini">',
    '<link rel="icon" type="image/png" href="/vicini/icon.png">', '<link rel="apple-touch-icon" href="/vicini/icon.png">',
  ].join("\n");
}
