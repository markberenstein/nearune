// Weekly "Who would you ask?" social posts (Mark, Nov 28 2026).
// Usage: node marketing/weekly-posts.cjs [YYYY-MM-DD of the Sunday] [outDir]
// Makes Mon/Wed/Fri square images (Instagram + Facebook versions) from the
// friend and family question pools in src/page.ts, plus captions.md.
// Needs: playwright (global) and @fontsource/manrope in marketing/node_modules.
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const root = path.join(__dirname, "..");
const page = fs.readFileSync(path.join(root, "src/page.ts"), "utf8");
function pool(name) {
  const i = page.indexOf("var " + name + " = [");
  const j = page.indexOf("];", i);
  return [...page.slice(i, j).matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1].replace(/\\'/g, "'")).filter((q) => q.length <= 90);
}
const qs = [...pool("QUESTIONS_FRIEND"), ...pool("QUESTIONS_FAMILY")].filter((q, k, a) => a.indexOf(q) === k);
const sunday = process.argv[2] || new Date().toISOString().slice(0, 10);
const out = process.argv[3] || path.join(root, "marketing/out", sunday);
fs.mkdirSync(out, { recursive: true });
const week = Math.max(0, Math.round((Date.parse(sunday) - Date.parse("2026-11-29")) / (7 * 864e5)));
const days = [1, 3, 5].map((d, i) => ({ day: ["Monday", "Wednesday", "Friday"][i], date: new Date(Date.parse(sunday) + d * 864e5).toISOString().slice(0, 10), q: qs[(week * 3 + i) % qs.length] }));
const font = (w) => "file://" + path.join(__dirname, "node_modules/@fontsource/manrope/files/manrope-latin-" + w + "-normal.woff2");
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const html = (q, link) => `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:M;src:url(${font(500)});font-weight:500}@font-face{font-family:M;src:url(${font(700)});font-weight:700}@font-face{font-family:M;src:url(${font(800)});font-weight:800}
html,body{margin:0}.c{width:1080px;height:1080px;box-sizing:border-box;padding:84px 88px 76px;background:#FFF7EC;font-family:M,sans-serif;color:#1F1A17;display:flex;flex-direction:column;position:relative;overflow:hidden}
.c:before{content:"";position:absolute;right:-180px;top:-180px;width:560px;height:560px;border-radius:50%;background:radial-gradient(circle,#F6DCC6 0%,rgba(246,220,198,0) 70%)}
.brand{display:flex;align-items:center;gap:20px;position:relative}.brand img{width:84px;height:84px;border-radius:20px;box-shadow:0 8px 24px rgba(120,60,30,.18)}.brand span{font-size:44px;font-weight:800;color:#A8522A}
.ask{margin:70px 0 0;font-size:64px;line-height:1.08;font-weight:800;letter-spacing:-2px;position:relative}.ask em{font-style:normal;color:#A8522A}
.q{margin-top:auto;background:#A8522A;color:#FFF8F1;border-radius:36px;padding:44px 48px}.q small{display:block;font-size:22px;font-weight:800;letter-spacing:4px;opacity:.85}.q b{display:block;margin-top:16px;font-size:54px;line-height:1.18;font-weight:800;letter-spacing:-.5px}
.foot{display:flex;justify-content:space-between;align-items:center;margin-top:40px}.u{color:#A8522A;font-weight:800;font-size:32px}.t{color:#5C3A28;font-weight:500;font-size:28px}
</style></head><body><div class="c"><div class="brand"><img src="file://${path.join(__dirname, "icon.png")}"><span>Nearune</span></div>
<p class="ask">Who's the first person<br>you'd <em>ask this?</em></p>
<div class="q"><small>TODAY'S QUESTION</small><b>${esc(q)}</b></div>
<div class="foot"><span class="u">${link}</span><span class="t">Closer only by invite.</span></div></div></body></html>`;
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1080, height: 1080 } })).newPage();
  let md = "# Nearune posts for the week of " + sunday + "\n\nPost the same question on Instagram and Facebook on each day. Use the matching image.\n\n";
  for (const d of days) {
    for (const [site, link] of [["instagram", "nearune.ai/ig"], ["facebook", "nearune.ai/fb"]]) {
      const f = path.join(out, d.date + "-" + d.day.toLowerCase() + "-" + site + ".html");
      fs.writeFileSync(f, html(d.q, link));
      await p.goto("file://" + f); await p.waitForTimeout(600);
      await p.screenshot({ path: f.replace(/\.html$/, ".png") }); fs.unlinkSync(f);
    }
    md += "## " + d.day + " " + d.date + "\nQuestion: " + d.q + "\n\nInstagram caption:\n```\n" + d.q + "\n\nWho's the first person you'd ask this? 👇\n\nTry Nearune free: link in bio (nearune.ai/ig)\n\nCloser only by invite.\n```\n\nFacebook caption:\n```\n" + d.q + "\n\nWho's the first person you'd ask this? 👇\n\nTry Nearune free: nearune.ai/fb\n\nCloser only by invite.\n```\n\n";
  }
  fs.writeFileSync(path.join(out, "captions.md"), md);
  await b.close();
  console.log(out);
})();
