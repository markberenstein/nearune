const { chromium, devices } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8801';
const init = () => { window.__copied=[]; try{ Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:t=>{window.__copied.push(t);return Promise.resolve()},readText:()=>Promise.resolve(window.__paste||'')}}); }catch(e){} try{ Object.defineProperty(navigator,'share',{configurable:true,value:undefined}); }catch(e){} };
let ipN = Math.floor(Math.random()*200);
async function page(b, dev, extra={}) {
  const ip = extra.ip || ('10.9.' + (ipN++ % 250) + '.' + (1+Math.floor(Math.random()*250)));
  const ctx = await b.newContext({ ...(devices[dev]||{}), deviceScaleFactor: 1, ...(extra.ua ? { userAgent: extra.ua } : {}), extraHTTPHeaders: { 'x-forwarded-for': ip, ...(extra.country ? { 'x-test-country': extra.country } : {}) } });
  const p = await ctx.newPage();
  await p.addInitScript(init);
  if (extra.capacitor) await p.addInitScript(() => { window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: {} }; });
  p.ip = ip; p.errors = []; p.on('pageerror', e => p.errors.push(String(e)));
  return p;
}
async function dump(p, l) { await p.waitForTimeout(1200); console.log('=== '+l+' '+p.url()); console.log((await p.innerText('body')).slice(0,1000)); }
module.exports = { chromium, devices, BASE, page, dump };
