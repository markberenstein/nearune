// Nearune — a personal link preview for each invite (Mark, Nov 29): the chat
// card shows the inviter's first name and today's question instead of a
// generic picture, so it reads as a friend reaching out. Drawn as SVG and
// turned into a PNG with resvg (WebAssembly, no native modules). Lines with
// scripts the bundled font can't draw (Hindi, Thai, Arabic...) fall back to
// the general invite picture.
import { initWasm, Resvg } from "@resvg/resvg-wasm";

let ready: Promise<boolean> | null = null;
let fonts: Uint8Array[] = [];
let iconUri = "";
function init(): Promise<boolean> {
  if (!ready) ready = (async () => {
    try {
      const wasm = await Bun.file(new URL(import.meta.resolve("@resvg/resvg-wasm/index_bg.wasm"))).arrayBuffer();
      await initWasm(wasm);
      fonts = [
        new Uint8Array(await Bun.file(import.meta.dir + "/fonts/Manrope-800.ttf").arrayBuffer()),
        new Uint8Array(await Bun.file(import.meta.dir + "/fonts/Manrope-600.ttf").arrayBuffer()),
      ];
      try {
        const icon = Bun.file(import.meta.dir + "/../marketing/icon.png");
        if (await icon.exists()) iconUri = "data:image/png;base64," + Buffer.from(await icon.arrayBuffer()).toString("base64");
      } catch {}
      return true;
    } catch (e) {
      console.error("[og-invite] init failed", e);
      return false;
    }
  })();
  return ready;
}

// Latin-script text (with accents) and common punctuation only.
export function cardCanDraw(s: string): boolean {
  return /^[ -ɏḀ-ỿ‐-‧′-› -ÿ\s]*$/.test(s);
}
function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
// Rough line wrapping by average glyph width (Manrope ExtraBold ~0.56em).
function wrap(text: string, size: number, maxW: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const perLine = Math.max(8, Math.floor(maxW / (size * 0.52)));
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? cur + " " + w : w;
    if (next.length > perLine && cur) { lines.push(cur); cur = w; } else cur = next;
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = kept[maxLines - 1].replace(/[\s,.;:!?]*$/, "") + "…";
    return kept;
  }
  return lines;
}

/** For Vicini's invite card (circle-card.ts): the same fonts and drawing, any picture. */
export async function drawCard(svg: string): Promise<Uint8Array | null> {
  if (!(await init())) return null;
  try { return new Resvg(svg, { font: { fontBuffers: fonts, defaultFontFamily: "Manrope", loadSystemFonts: false }, fitTo: { mode: "width", value: 1200 } }).render().asPng(); }
  catch (e) { console.error("[og-invite] card failed", e); return null; }
}

const cache = new Map<string, Uint8Array>();

// heading: e.g. "Dana asked you", line: the question, foot: a short tagline.
export async function renderInviteCard(heading: string, question: string, foot: string): Promise<Uint8Array | null> {
  const key = heading + "|" + question + "|" + foot;
  const hit = cache.get(key);
  if (hit) return hit;
  if (!(await init())) return null;
  const size = question.length > 90 ? 52 : question.length > 55 ? 60 : 68;
  const lines = wrap("“" + question + "”", size, 1040, 3);
  const lh = Math.round(size * 1.18);
  const qTop = 250;
  const qSvg = lines.map((l, i) => `<text x="80" y="${qTop + i * lh}" font-family="Manrope" font-weight="800" font-size="${size}" fill="#1F1A17">${esc(l)}</text>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs><radialGradient id="g" cx="1" cy="0" r="0.9"><stop offset="0" stop-color="#F6DCC6"/><stop offset="1" stop-color="#FFF7EC"/></radialGradient></defs>
  <rect width="1200" height="630" fill="url(#g)"/>
  ${iconUri ? `<image href="${iconUri}" x="80" y="64" width="76" height="76"/>` : ""}
  <text x="${iconUri ? 176 : 80}" y="118" font-family="Manrope" font-weight="800" font-size="46" fill="#A8522A">${esc(heading)}</text>
  ${qSvg}
  <rect x="80" y="${qTop + lines.length * lh - 10}" width="120" height="8" rx="4" fill="#A8522A"/>
  <text x="80" y="574" font-family="Manrope" font-weight="800" font-size="34" fill="#A8522A">Nearune</text>
  <text x="1120" y="574" text-anchor="end" font-family="Manrope" font-weight="600" font-size="28" fill="#5C3A28">${esc(foot)}</text>
</svg>`;
  try {
    const r = new Resvg(svg, { font: { fontBuffers: fonts, defaultFontFamily: "Manrope", loadSystemFonts: false }, fitTo: { mode: "width", value: 1200 } });
    const png = r.render().asPng();
    if (cache.size > 300) cache.clear();
    cache.set(key, png);
    return png;
  } catch (e) {
    console.error("[og-invite] render failed", e);
    return null;
  }
}
