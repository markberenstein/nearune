// Nearune invite + join journeys, end to end. Every path a friend can take.
const fs = require('fs');
const { chromium, BASE, page } = require('./lib.cjs'); const { makeInvite } = require('./inviter.cjs');
const STATE_DIR = process.env.STATE_DIR; if (!STATE_DIR) { console.error('Run through run.sh'); process.exit(2); }
const results = [];
const NET = '10.' + (20 + Math.floor(Math.random()*200)) + '.';
const { execSync } = require('child_process');
async function restartServer() { // the server caches rooms in memory; a restart makes it read the edited file
  try { execSync("fuser -k " + new URL(BASE).port + "/tcp"); } catch {}
  await new Promise(r => setTimeout(r, 800));
  execSync("cd " + STATE_DIR + " && (PORT=" + new URL(BASE).port + " NEARUNE_TEST_GEO=1 nohup bun src/server.ts >> server.log 2>&1 &)", { shell: '/bin/bash' });
  for (let i = 0; i < 40; i++) { try { if ((await fetch(BASE + '/healthz')).ok) return; } catch {} await new Promise(r => setTimeout(r, 500)); }
}
const rec = (name, ok, info='') => { results.push({ name, ok, info }); console.log((ok?'PASS ':'FAIL ')+name+(info?' — '+info:'')); };
const joined = (room) => { try { const s = JSON.parse(fs.readFileSync(STATE_DIR+'/local-state-'+room+'.json','utf8')); return !!(s.people && s.people.nikita && s.people.nikita.confirmed && s.people.mark && s.people.mark.confirmed); } catch { return false; } };
async function finishJoin(f, room, label) {
  // On the room's invite screen: add a name and join.
  try {
    await f.waitForSelector('input[placeholder="Your name"]', { timeout: 15000 });
    await f.fill('input[placeholder="Your name"]', 'Friend ' + label);
    await f.click('button:has-text("Join")');
    for (let i = 0; i < 30 && !joined(room); i++) await f.waitForTimeout(500);
    return joined(room);
  } catch (e) { return false; }
}
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
const ANDROID_APP_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.0.0 Mobile Safari/537.36';
async function appPage(b, dev, ip, platform, country) {
  const p = await page(b, dev, { ip, ...(country ? { country } : {}), ...(platform === 'android' ? { ua: ANDROID_APP_UA } : {}) });
  await p.addInitScript((pl) => { window.Capacitor = { isNativePlatform: () => true, getPlatform: () => pl, Plugins: {} }; }, platform);
  await p.route(/apps\.apple\.com|play\.google\.com|itunes\.apple\.com/, r => r.fulfill({ status: 200, body: 'STORE' }));
  return p;
}
// Records what a page copies, even when it leaves for the store right after.
async function recordCopies(p) { const got = []; await p.exposeFunction('__rec', (t) => { got.push(t); }); await p.addInitScript(() => { try { const c = navigator.clipboard, w = c.writeText; c.writeText = (t) => { try { window.__rec(t); } catch (e) {} return w(t); }; } catch (e) {} }); return got; }
async function store(p) { await p.route(/apps\.apple\.com|play\.google\.com|itunes\.apple\.com/, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<html>STORE</html>' })); }

(async () => {
  const b = await chromium.launch();

  // 1. The message itself
  const inv = await makeInvite(b, BASE);
  rec('Invite message has iPhone and Android links', !!(inv.a && inv.g), inv.a + ' | ' + inv.g);
  rec('Invite message: each link on its own line with a blank line above (Dec 11)', /\n\niPhone: \S+\n\nAndroid: \S+\s*$/.test(inv.message), JSON.stringify(inv.message.slice(-170)));
  rec('Inviter page has no script errors', inv.p.errors.length === 0, inv.p.errors.join(' | '));

  // 2. Chat preview robots get the personal card
  for (const [bot, ua] of [['WhatsApp', 'WhatsApp/2.23.20.0 A'], ['iMessage', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0'], ['Telegram', 'TelegramBot (like TwitterBot)']]) {
    for (const link of [inv.a, inv.g]) {
      const r = await fetch(link, { headers: { 'user-agent': ua } });
      const html = await r.text();
      const title = (html.match(/og:title" content="([^"]*)"/) || [])[1] || '';
      const img = (html.match(/og:image" content="([^"]*)"/) || [])[1] || '';
      let imgOk = false; if (img) { const ir = await fetch(img.replace(/^https?:\/\/[^/]+/, BASE)); imgOk = ir.ok && /image\/png/.test(ir.headers.get('content-type') || ''); }
      rec(`${bot} preview of ${link.includes('/a/') ? 'iPhone' : 'Android'} link shows personal card`, /Inviter/.test(title) && /\/og\/invite\//.test(img) && imgOk, 'title="' + title + '" image=' + (img ? img.replace(/^https?:\/\/[^/]+/, '') : 'none'));
    }
  }

  // 3. iPhone friend without the app: link -> App Store -> install -> app opens in the room -> join
  { const inv2 = await makeInvite(b, BASE); const ip = NET + '1.1';
    const f = await page(b, 'iPhone 13', { ip, ua: IPHONE_UA }); await store(f); const got2 = await recordCopies(f);
    await f.goto(inv2.a).catch(() => {}); await f.waitForTimeout(1200);
    const card = await f.innerText('body').catch(() => '');
    rec('iPhone (no app): link shows a one-tap page with the inviter, the full-version line and Get Nearune', /Inviter invited you/.test(card) && /Get Nearune/.test(card) && /full version of Nearune/.test(card), card.slice(0, 120).replace(/\s+/g, ' '));
    await f.click('#go').catch(() => {}); await f.waitForTimeout(1500);
    const copied = got2.join(' ');
    rec('iPhone (no app): Get Nearune copies the invite', copied.includes('/j/' + inv2.room + '/' + inv2.token), copied);
    rec('iPhone (no app): Get Nearune goes to the App Store', /apps\.apple\.com/.test(f.url()), f.url());
    rec('iPhone (no app): store-link page has no script errors', f.errors.length === 0, f.errors.join(' | '));
    const app = await appPage(b, 'iPhone 13', ip, 'ios'); await app.goto(BASE + '/'); await app.waitForTimeout(3000);
    rec('iPhone: first app open lands in the invite', app.url().includes('/r/' + inv2.room + '/') && /invite=/.test(app.url()), app.url());
    rec('iPhone: friend joins in the app', await finishJoin(app, inv2.room, 'iPhone'));
  }

  // 4. Android friend without the app: link -> Play (via intent) -> install -> app opens in the room -> join
  { const inv3 = await makeInvite(b, BASE); const ip = NET + '2.1';
    const r = await fetch(inv3.g, { headers: { 'user-agent': ANDROID_UA, 'x-forwarded-for': ip } }); const html = await r.text();
    rec('Android (no app): link page tries the app, falls back to Play with the room', /intent:\/\//.test(html) && /package=com\.nearune\.app/.test(html) && /browser_fallback_url=[^;]*utm_content%253D/.test(html) && html.includes(inv3.room));
    const app = await appPage(b, 'Pixel 5', ip, 'android'); await app.goto(BASE + '/'); await app.waitForTimeout(3000);
    rec('Android: first app open lands in the invite', app.url().includes('/r/' + inv3.room + '/') && /invite=/.test(app.url()), app.url());
    rec('Android: friend joins in the app', await finishJoin(app, inv3.room, 'Android'));
  }

  // 5. App already installed: universal link / app link opens the app at the link
  for (const [pl, dev, key] of [['ios', 'iPhone 13', 'a'], ['android', 'Pixel 5', 'g']]) {
    const inv4 = await makeInvite(b, BASE);
    const app = await appPage(b, dev, NET + '3.' + (pl === 'ios' ? 1 : 2), pl);
    await app.goto(inv4[key]).catch(() => {}); await app.waitForTimeout(2500);
    rec(`${pl === 'ios' ? 'iPhone' : 'Android'} (app installed): link opens the invite inside the app`, app.url().includes('/r/' + inv4.room + '/') && /invite=/.test(app.url()), app.url());
    rec(`${pl === 'ios' ? 'iPhone' : 'Android'} (app installed): friend joins`, await finishJoin(app, inv4.room, 'installed-' + pl));
  }

  // 6. Installed on a different network (Wi-Fi -> cellular): paste box with the whole message
  { const inv5 = await makeInvite(b, BASE);
    const app = await appPage(b, 'iPhone 13', NET + '4.9', 'ios');
    await app.addInitScript((m) => { window.__paste = m; }, inv5.message);
    await app.goto(BASE + '/'); await app.waitForTimeout(3000);
    const box = await app.$('button:has-text("Paste your invite link")');
    rec('New network: "Paste your invite link" box shows', !!box);
    if (box) { await box.click(); await app.waitForTimeout(2500); }
    rec('New network: pasting the invite message opens the invite', app.url().includes('/r/' + inv5.room + '/') && /invite=/.test(app.url()), app.url());
    rec('New network: friend joins', await finishJoin(app, inv5.room, 'paste'));
  }

  // 6a. The Dec 9 case, end to end: link tapped on one network, app opened on
  // another, so the handoff misses. Get Nearune copied the invite, so the app's
  // paste box finds it.
  for (const [pl, dev, key, ua] of [['ios', 'iPhone 13', 'a', IPHONE_UA], ['android', 'Pixel 5', 'g', ANDROID_UA]]) {
    const invx = await makeInvite(b, BASE); const label = pl === 'ios' ? 'iPhone' : 'Android';
    const f = await page(b, dev, { ip: NET + '11.' + (pl === 'ios' ? 1 : 2), ua }); await store(f); const gotx = await recordCopies(f);
    await f.route(/^intent:/, r => r.abort()).catch(() => {});
    await f.goto(invx[key]).catch(() => {}); await f.waitForTimeout(1200);
    await f.click('#go').catch(() => {}); await f.waitForTimeout(1200);
    const copied = gotx.join(' ');
    const app = await appPage(b, dev, NET + '12.' + (pl === 'ios' ? 1 : 2), pl);
    await app.addInitScript((m) => { window.__paste = m; }, copied);
    await app.goto(BASE + '/'); await app.waitForTimeout(3000);
    const missed = !/invite=/.test(app.url());
    const box = await app.$('button:has-text("Paste your invite link")');
    if (box) { await box.click(); await app.waitForTimeout(2500); }
    rec(`${label}, different network: handoff misses, Paste your invite link opens the copied invite`, missed && !!box && app.url().includes('/r/' + invx.room + '/') && /invite=/.test(app.url()), 'copied=' + copied + ' -> ' + app.url());
    rec(`${label}, different network: friend joins`, await finishJoin(app, invx.room, 'net-' + pl));
  }

  // 6c. Dec 9 follow-up: network doesn't match, but one invite was tapped in
  // the same country, so the app asks "Are you joining Inviter's room?".
  for (const [pl, dev, key, ua, cc] of [['ios', 'iPhone 13', 'a', IPHONE_UA, 'CL'], ['android', 'Pixel 5', 'g', ANDROID_UA, 'AR']]) {
    const invy = await makeInvite(b, BASE); const label = pl === 'ios' ? 'iPhone' : 'Android';
    const f = await page(b, dev, { ip: NET + '13.' + (pl === 'ios' ? 1 : 2), ua, country: cc }); await store(f);
    await f.route(/^intent:/, r => r.abort()).catch(() => {});
    await f.goto(invy[key]).catch(() => {}); await f.waitForTimeout(1500);
    const app = await appPage(b, dev, NET + '14.' + (pl === 'ios' ? 1 : 2), pl, cc);
    await app.goto(BASE + '/'); await app.waitForTimeout(3000);
    const q = await app.$('#invConfirm'); const qt = q ? await q.innerText() : '';
    rec(`${label}, other network, same country: app asks "Are you joining Inviter's room?"`, !!q && /Are you joining Inviter's room\?/.test(qt), qt.replace(/\s+/g, ' ').slice(0, 120));
    if (q) { await app.click('#invConfirm button:has-text("Yes")'); await app.waitForTimeout(2500); }
    rec(`${label}, other network, same country: Yes opens the invite`, app.url().includes('/r/' + invy.room + '/') && /invite=/.test(app.url()), app.url());
    rec(`${label}, other network, same country: friend joins`, await finishJoin(app, invy.room, 'ask-' + pl));
  }

  // 6d. Saying No: no room is opened, "Got an invite?" shows instead.
  { const invz = await makeInvite(b, BASE);
    const f = await page(b, 'iPhone 13', { ip: NET + '15.1', ua: IPHONE_UA, country: 'UY' }); await store(f);
    await f.goto(invz.a).catch(() => {}); await f.waitForTimeout(1500);
    const app = await appPage(b, 'iPhone 13', NET + '15.2', 'ios', 'UY'); await app.goto(BASE + '/'); await app.waitForTimeout(3000);
    const q = await app.$('#invConfirm');
    if (q) { await app.click('#invConfirm button:has-text("No")'); await app.waitForTimeout(1200); }
    rec('Asked and answered No: stays on home, "Got an invite?" shows', !!q && !(await app.$('#invConfirm')) && !!(await app.$('#invPaste')) && !/invite=/.test(app.url()), app.url());
  }

  // 6e. Two invites tapped in the same country: no guessing.
  { const i1 = await makeInvite(b, BASE), i2 = await makeInvite(b, BASE);
    for (const [inv, n] of [[i1, 1], [i2, 2]]) { const f = await page(b, 'iPhone 13', { ip: NET + '16.' + n, ua: IPHONE_UA, country: 'PE' }); await store(f); await f.goto(inv.a).catch(() => {}); await f.waitForTimeout(1200); }
    const app = await appPage(b, 'iPhone 13', NET + '16.9', 'ios', 'PE'); await app.goto(BASE + '/'); await app.waitForTimeout(3000);
    rec('Two invites in the same country: no question asked, "Got an invite?" shows', !(await app.$('#invConfirm')) && !!(await app.$('#invPaste')), app.url());
  }

  // 6f. Got an invite? -> typing the room code opens the invite.
  { const invc = await makeInvite(b, BASE);
    const app = await appPage(b, 'iPhone 13', NET + '17.1', 'ios'); await app.goto(BASE + '/'); await app.waitForTimeout(3000);
    const inp = await app.$('#invPaste input[placeholder="Room code"]');
    if (inp) { await inp.fill(invc.room); await app.click('#invPaste button:has-text("Join")'); await app.waitForTimeout(2500); }
    rec('Got an invite?: typing the room code opens the invite', !!inp && app.url().includes('/r/' + invc.room + '/') && /invite=/.test(app.url()), app.url());
    rec('Got an invite?: friend joins after typing the code', await finishJoin(app, invc.room, 'code'));
    rec('Home page (app) has no script errors', app.errors.length === 0, app.errors.join(' | '));
  }

  // 6b. Same network, someone else installs after the friend joined: starts fresh
  { const inv11 = await makeInvite(b, BASE); const ip = NET + '10.1';
    const f = await page(b, 'iPhone 13', { ip, ua: IPHONE_UA }); await store(f); await f.goto(inv11.a).catch(() => {});
    const app = await appPage(b, 'iPhone 13', ip, 'ios'); await app.goto(inv11.a).catch(() => {}); await app.waitForTimeout(2000); await finishJoin(app, inv11.room, 'house1');
    const other = await appPage(b, 'iPhone 13', ip, 'ios'); await other.goto(BASE + '/'); await other.waitForTimeout(3000);
    rec('Same network, another new install after the join: not sent into the used invite', !/invite=/.test(other.url()), other.url());
  }

  // 7. Room code typed under "Join a room"
  { const inv6 = await makeInvite(b, BASE);
    const r = await fetch(BASE + '/api/join-code?code=' + inv6.room, { headers: { 'x-forwarded-for': NET + '5.1' } }); const d = await r.json();
    const app = await appPage(b, 'iPhone 13', NET + '5.2', 'ios'); await app.goto(BASE + d.dest).catch(() => {}); await app.waitForTimeout(2500);
    rec('Room code (in the app): Join a room opens the invite', app.url().includes('/r/' + inv6.room + '/') && /invite=/.test(app.url()), d.dest + ' -> ' + app.url());
  }

  // 8. Computer: /j/ page, join in the browser
  { const inv7 = await makeInvite(b, BASE);
    const f = await page(b, 'Desktop Chrome', { ip: NET + '6.1' });
    await f.goto(BASE + '/j/' + inv7.room + '/' + inv7.token);
    const hasBrowser = await f.$('text=Or join in the browser');
    rec('Computer: invite page offers joining in the browser', !!hasBrowser);
    if (hasBrowser) { await hasBrowser.click(); rec('Computer: friend joins in the browser', await finishJoin(f, inv7.room, 'desktop')); }
    rec('Computer: invite page has no script errors', f.errors.length === 0, f.errors.join(' | '));
  }

  // 9. Phone with no app wanting the browser (?web=1 fallback)
  { const inv8 = await makeInvite(b, BASE);
    const f = await page(b, 'iPhone 13', { ip: NET + '7.1', ua: IPHONE_UA }); await store(f);
    await f.goto(BASE + '/j/' + inv8.room + '/' + inv8.token + '?web=1'); await f.waitForTimeout(1500);
    const link = await f.$('text=Join here in your browser instead');
    rec('Phone browser fallback (?web=1): join in the browser is offered', !!link, f.url());
    if (link) { await link.click(); rec('Phone browser fallback: friend joins', await finishJoin(f, inv8.room, 'web1')); }
  }

  // 9b. Phone with no app: the store page's "Join here in your browser instead"
  for (const [label, dev, ua, kind, ip] of [['iPhone', 'iPhone 13', IPHONE_UA, 'a', '7.2'], ['Android', 'Pixel 5', ANDROID_UA, 'g', '7.3']]) {
    const invB = await makeInvite(b, BASE);
    const f = await page(b, dev, { ip: NET + ip, ua }); await store(f);
    const steps = []; f.on('request', r => { if (r.url().includes('/api/invite-event')) steps.push(JSON.parse(r.postData() || '{}').step); });
    await f.goto(invB[kind]).catch(() => {}); await f.waitForTimeout(1200);
    const link = await f.$('#web');
    rec(`${label} store page: "Join here in your browser instead" is visible`, !!link && await link.isVisible());
    if (link) {
      await link.click(); await f.waitForTimeout(1500);
      rec(`${label} store page: browser option is logged and opens the join form`, steps.includes('browser_fallback_tap') && !steps.includes('store_tap') && f.url().includes('/r/' + invB.room + '/?invite='), steps.join(',') + ' -> ' + f.url());
      rec(`${label} store page: friend joins in the browser`, await finishJoin(f, invB.room, 'fallback-' + kind));
    }
    rec(`${label} store page: no script errors`, f.errors.length === 0, f.errors.join(' | '));
  }

  // 9c. Store page badges: each copies the invite, logs its store, then goes there
  for (const [label, dev, ua, kind, n] of [['iPhone', 'iPhone 13', IPHONE_UA, 'a', 1], ['Android', 'Pixel 5', ANDROID_UA, 'g', 3]]) {
    for (const [id, which, host, m] of [['apple', 'apple', /apps\.apple\.com/, 0], ['play', 'google', /play\.google\.com/, 1]]) {
      const invD = await makeInvite(b, BASE);
      const f = await page(b, dev, { ip: NET + '18.' + (n + m), ua }); await store(f); const got = await recordCopies(f);
      const taps = []; f.on('request', r => { if (r.url().includes('/api/invite-event')) taps.push(JSON.parse(r.postData() || '{}')); });
      await f.goto(invD[kind]).catch(() => {}); await f.waitForTimeout(1200);
      const order = await f.evaluate((id) => ['go', id, 'web'].map(x => document.getElementById(x).getBoundingClientRect().top), id).catch(() => []);
      rec(`${label} store page: ${id} badge is between Get Nearune and the browser option`, order.length === 3 && order[0] < order[1] && order[1] < order[2], order.join(','));
      await f.click('#' + id).catch(() => {}); await f.waitForTimeout(1500);
      rec(`${label} store page: ${id} badge copies the invite, logs the store and goes there`, got.join(' ').includes('/j/' + invD.room + '/' + invD.token) && taps.some(t => t.step === 'store_tap' && t.store === which) && host.test(f.url()), JSON.stringify(taps) + ' -> ' + f.url());
    }
  }

  // 10. Links last 5 days: a 4-day-old one still joins, a 6-day-old one has expired
  { const inv9 = await makeInvite(b, BASE); const inv4d = await makeInvite(b, BASE);
    const fn4 = STATE_DIR + '/local-state-' + inv4d.room + '.json'; const s4 = JSON.parse(fs.readFileSync(fn4, 'utf8'));
    s4.pendingInvite.nikita.at = new Date(Date.now() - 4 * 864e5).toISOString(); fs.writeFileSync(fn4, JSON.stringify(s4));
    const fn = STATE_DIR + '/local-state-' + inv9.room + '.json'; const s = JSON.parse(fs.readFileSync(fn, 'utf8'));
    s.pendingInvite.nikita.at = new Date(Date.now() - 6 * 864e5).toISOString(); fs.writeFileSync(fn, JSON.stringify(s));
    await restartServer();
    const f = await page(b, 'iPhone 13', { ip: NET + '8.1', ua: IPHONE_UA }); await store(f);
    await f.goto(inv9.a).catch(() => {}); await f.waitForTimeout(2000);
    const txt = await f.innerText('body').catch(() => '');
    rec('Expired iPhone link: friend sees an explanation, not the store', !/apps\.apple\.com/.test(f.url()) && /last 5 days/.test(txt), f.url() + ' :: ' + txt.slice(0, 140).replace(/\s+/g, ' '));
    const f4 = await page(b, 'iPhone 13', { ip: NET + '8.2', ua: IPHONE_UA }); await store(f4);
    await f4.goto(inv4d.a).catch(() => {}); await f4.click('#web').catch(() => {});
    rec('4-day-old link: friend still joins', await finishJoin(f4, inv4d.room, 'day4'));
  }

  // 11. Link already used (friend joined), opened again
  { const inv10 = await makeInvite(b, BASE);
    const f = await page(b, 'Desktop Chrome', { ip: NET + '9.1' });
    await f.goto(BASE + '/j/' + inv10.room + '/' + inv10.token); await f.click('text=Or join in the browser'); await finishJoin(f, inv10.room, 'used');
    const g = await page(b, 'iPhone 13', { ip: NET + '9.2', ua: IPHONE_UA }); await store(g);
    await g.goto(inv10.a).catch(() => {}); await g.waitForTimeout(2000);
    rec('Used link opened again: no crash, explains or opens', !/error|cannot|not found/i.test(await g.innerText('body').catch(() => '')) , g.url());
  }

  // 12. City check says "enter a city" once (state or country typed): friend can fix it and join
  { const inv12 = await makeInvite(b, BASE);
    const f = await page(b, 'Desktop Chrome', { ip: NET + '12.1' });
    let once = false;
    await f.route('**/api/accept-invite', async (r) => { if (!once) { once = true; return r.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"city_required"}' }); } return r.continue(); });
    await f.goto(BASE + '/j/' + inv12.room + '/' + inv12.token); await f.click('text=Or join in the browser');
    await f.waitForSelector('input[placeholder="Your name"]'); await f.fill('input[placeholder="Your name"]', 'Friend city');
    await f.click('button:has-text("Join")'); await f.waitForTimeout(1500);
    const city = await f.$('input[placeholder^="City"]');
    rec('City not accepted: friend is asked for a city with a clear message', !!city && /enter a city/i.test(await f.innerText('body')));
    if (city) { await city.fill('Oakland, CA'); await f.click('button:has-text("Join")'); for (let i = 0; i < 30 && !joined(inv12.room); i++) await f.waitForTimeout(500); }
    rec('City not accepted: friend joins after typing a city', joined(inv12.room));
  }

  // 13. Computer opens the iPhone or Android link from the invite message (Dec 10).
  // Dec 8-9: these links sent every non-phone visitor to a store page, so a
  // friend on a PC could not reach the room. A computer must land on the /j/
  // page and be able to join in the browser. An iPad in desktop mode (Mac UA
  // with touch) is a phone: it keeps the store flow.
  const WIN_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
  const MAC_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';
  const LINUX_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
  for (const [label, ua, link] of [['Windows Chrome, iPhone link', WIN_UA, 'a'], ['Windows Chrome, Android link', WIN_UA, 'g'], ['Mac Safari, iPhone link', MAC_UA, 'a'], ['Mac Safari, Android link', MAC_UA, 'g'], ['Linux Chrome, iPhone link', LINUX_UA, 'a']]) {
    const invC = await makeInvite(b, BASE);
    const f = await page(b, 'Desktop Chrome', { ip: NET + '13.' + (1 + Math.floor(Math.random() * 200)), ua });
    await store(f);
    await f.goto(invC[link]).catch(() => {}); await f.waitForTimeout(1500);
    const url = f.url(); const body = await f.innerText('body').catch(() => '');
    const onInvitePage = url.includes('/j/' + invC.room + '/');
    const offersBrowser = /Or join in the browser/i.test(body);
    rec('Computer opens link (' + label + '): lands on the invite page, not a store page', onInvitePage && offersBrowser, url);
    if (offersBrowser) { await f.click('text=Or join in the browser'); rec('Computer opens link (' + label + '): friend joins in the browser', await finishJoin(f, invC.room, 'c13')); }
  }
  { const invI = await makeInvite(b, BASE);
    const f = await page(b, 'Desktop Chrome', { ip: NET + '13.250', ua: MAC_UA });
    await f.addInitScript(() => { try { Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, get: () => 5 }); } catch (e) {} });
    await store(f);
    await f.goto(invI.a).catch(() => {}); await f.waitForTimeout(1500);
    rec('iPad in desktop mode (Mac UA with touch) keeps the store flow', !f.url().includes('/j/') && /Get Nearune/i.test(await f.innerText('body').catch(() => '')), f.url());
  }

  // 14. A link a friend already joined with keeps working forever (Mark, Dec 10):
  // opening it again on a new device takes that person back into the room, with no
  // form, from the plain link, the iPhone link and the Android link, on a computer
  // and on phones. It must not show the join form again, and must not leak the token.
  {
    const invU = await makeInvite(b, BASE);
    const f1 = await page(b, 'Desktop Chrome', { ip: NET + '14.1', ua: WIN_UA });
    await f1.goto(BASE + '/j/' + invU.room + '/' + invU.token).catch(() => {});
    const br = await f1.waitForSelector('text=Or join in the browser', { timeout: 15000 }).catch(() => null);
    if (br) await br.click();
    rec('Used link: friend joins first', br ? await finishJoin(f1, invU.room, 'first') : false);
    for (const [label, dev, ua, url, ip] of [
      ['plain link on a new computer', 'Desktop Chrome', WIN_UA, BASE + '/j/' + invU.room + '/' + invU.token, NET + '14.2'],
      ['iPhone link on a new computer', 'Desktop Chrome', WIN_UA, invU.a, NET + '14.3'],
      ['Android link on a new computer', 'Desktop Chrome', LINUX_UA, invU.g, NET + '14.4'],
    ]) {
      const f = await page(b, dev, { ip, ua });
      await store(f);
      await f.goto(url).catch(() => {}); await f.waitForTimeout(2500);
      const u = f.url();
      const viewer = await f.evaluate((r) => { try { return localStorage.getItem('sameSkyViewer:' + r); } catch (e) { return 'ERR'; } }, invU.room).catch(() => 'ERR');
      const nameBox = await f.locator('input[placeholder="Your name"]').count().catch(() => 0);
      rec('Used link (' + label + '): goes back into the room, no join form', u.includes('/r/' + invU.room + '/') && viewer === 'nikita' && nameBox === 0, u + ' viewer=' + viewer + ' nameBoxes=' + nameBox);
    }
    const fp = await page(b, 'iPhone 13', { ip: NET + '14.5', ua: IPHONE_UA });
    await store(fp);
    await fp.goto(invU.a).catch(() => {}); await fp.waitForTimeout(2000);
    const pb = await fp.innerText('body').catch(() => '');
    rec('Used link (iPhone link on a phone): shows the Get Nearune page, not an error', /Get Nearune/i.test(pb), fp.url());
    const st = await fetch(BASE + '/r/' + invU.room + '/api/state').then(r => r.text()).catch(() => '');
    rec('Used link: the saved link is not exposed in the room state', st.length > 0 && !st.includes(invU.token));
  }

  // 15. After Send: the room page says "Not opened yet" with every way to send,
  // until the friend opens it. Every Send tap reports how it ended.
  {
    const invO = await makeInvite(b, BASE); const p = invO.p;
    const shares = []; p.on('request', r => { if (r.url().includes('/api/invite-share')) shares.push(JSON.parse(r.postData() || '{}').result); });
    const later = async () => { const x = p.locator('button:has-text("Not now"), button:has-text("Maybe later")').first(); if (await x.count()) await x.click().catch(() => {}); await p.waitForTimeout(1500); };
    for (const [err, want] of [['AbortError', 'cancelled'], ['NotAllowedError', 'failed']]) {
      await p.evaluate((n) => { Object.defineProperty(navigator, 'share', { configurable: true, value: () => Promise.reject(new DOMException('x', n)) }); }, err);
      await p.waitForTimeout(7000); // the page redraws on its next poll
      // The big Send invite button: on the full-screen card the first time, then (after
      // "Not now" goes to the room) on the room's invite card. The last one is on top.
      await p.locator('button.invite-send-big').last().click().catch(() => {}); await p.waitForTimeout(1000);
      rec('Send, share screen ' + want + ': reported, and the inviter is told it was not sent', shares.includes(want) && /Didn't send it/.test(await p.innerText('body')), shares.join(','));
      await later();
    }
    await p.locator('button:has-text("Copy link")').first().click().catch(() => {}); await p.waitForTimeout(2500); await later();
    const body = async () => { await p.reload(); await p.waitForTimeout(4000); await later(); return p.innerText('body'); };
    const t1 = await body();
    rec('After sending: says Not opened yet, with every way to send and the link', shares.includes('copied') && ['Not opened yet', 'WhatsApp', 'text message', 'Email invite', 'Copy link', '/j/' + invO.room + '/'].every(x => t1.includes(x)), shares.join(',') + ' ' + t1.slice(0, 200).replace(/\s+/g, ' '));
    for (const link of [invO.a, invO.g]) await fetch(link, { headers: { 'user-agent': 'WhatsApp/2.23.20.0 A' } });
    rec('A chat preview robot does not count as opened', (await body()).includes('Not opened yet'));
    const f = await page(b, 'iPhone 13', { ip: NET + '15.1', ua: IPHONE_UA }); await store(f);
    await f.goto(invO.a).catch(() => {}); await f.waitForTimeout(1500);
    const t2 = await body();
    rec('Friend opens it: the room page says Opened, but not joined yet', t2.includes('Opened, but not joined yet') && !t2.includes('Not opened yet'));
    rec('After Send: no script errors', p.errors.length === 0, p.errors.join(' | '));
  }

  // 16. The invite screen right after sign-up (Dec 12): one big Send invite button with
  // the link already made, the written message, WhatsApp first, Make a friend; the
  // "Didn't send it?" card has Copy link and Send it later, and later lands in the room.
  {
    const p = await page(b, 'iPhone 13', { ip: NET + '16.1', ua: IPHONE_UA });
    const links = []; p.on('request', r => { if (r.url().includes('/api/invite') && /"via":"link"/.test(r.postData() || '')) links.push(Date.now()); });
    await p.goto(BASE + '/new'); await p.click('text=Create room');
    await p.fill('input[placeholder="What your friend calls you"]', 'Inviter');
    await p.fill('input[placeholder^="City"]', 'San Mateo, CA');
    await p.click('text=Continue'); await p.waitForSelector('text=Invite someone to your room', { timeout: 30000 });
    await p.waitForTimeout(1500);
    rec('Sign-up: the invite link is made before "who is it for" is picked', links.length >= 1, links.length + ' link requests');
    await p.click('text=Invite someone you know'); await p.waitForTimeout(600);
    const pre = await p.innerText('.picker-overlay').catch(() => '');
    rec('Invite screen: Make a friend is offered before choosing who', /Make a friend instead/.test(pre));
    await p.click('.picker-overlay button.reg-chip:has-text("Friend")'); await p.waitForTimeout(1200);
    const big = p.locator('.picker-overlay button.invite-send-big');
    const bigText = await big.innerText().catch(() => '');
    rec('Invite screen: one big Send button, ready at once, without answering first', (await big.count()) === 1 && !/Getting your link/.test(bigText), bigText);
    const order = await p.evaluate(() => { const o = document.querySelector('.picker-overlay'); const els = [...o.querySelectorAll('button.invite-send-big, a, button.invite-copy')].map(e => e.className.includes('invite-send-big') ? 'send' : e.className.includes('invite-copy') ? 'copy' : /WhatsApp/.test(e.textContent) ? 'whatsapp' : /text message/.test(e.textContent) ? 'text' : 'other'); return els.filter(x => x !== 'other').join(','); });
    rec('Invite screen: Send first, then WhatsApp, text, Copy link', order === 'send,whatsapp,text,copy', order);
    const msg = await p.locator('.picker-overlay div').filter({ hasText: 'Get Nearune and it opens right into our spot' }).last().innerText().catch(() => '');
    rec('Invite screen: shows the written message with both store links', /\/a\//.test(msg) && /\/g\//.test(msg), msg.slice(0, 120).replace(/\s+/g, ' '));
    rec('Invite screen: Make a friend is offered after choosing who', /Make a friend instead/.test(await p.innerText('.picker-overlay')));
    await p.evaluate(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: () => Promise.reject(new DOMException('x', 'AbortError')) }); });
    await p.waitForTimeout(7000);
    await p.locator('.picker-overlay button.invite-send-big').last().click().catch(() => {}); await p.waitForTimeout(1000);
    const c = await p.innerText('.picker-overlay').catch(() => '');
    rec('Share screen closed: card offers Copy link and Send it later', /Didn't send it/.test(c) && (await p.locator('.picker-overlay button.invite-copy').count()) === 1 && (await p.locator('.picker-overlay button.invite-later').count()) === 1, c.slice(0, 160).replace(/\s+/g, ' '));
    await p.locator('button:has-text("Not now")').first().click().catch(() => {}); await p.waitForTimeout(1500);
    await p.waitForTimeout(6000); // through a redraw
    const room = await p.innerText('body');
    rec('Not now / later: lands in the room, the full-screen step does not come back', (await p.locator('.picker-overlay').count()) === 0 && (await p.locator('.card button.invite-send-big').count()) === 1 && /Make a friend instead/.test(room));
    // Room never sent: a ?resend=1 link (the Dec 11 sorry alert) says "hasn't gone out yet", no "did you see my invite".
    const rid = p.url().match(/\/r\/([a-z0-9]+)/)[1];
    await p.goto(BASE + '/r/' + rid + '/?resend=1'); await p.waitForTimeout(4000);
    const rs = await p.innerText('.picker-overlay').catch(() => '');
    rec('Never sent + resend link: "Your invite hasn\'t gone out yet", no follow-up line', /hasn't gone out yet/.test(rs) && !/Did you see my Nearune invite/.test(rs), rs.slice(0, 160).replace(/\s+/g, ' '));
    rec('Invite screen: no script errors', p.errors.length === 0, p.errors.join(' | '));
    // Asking for the link again (every page load does) is not stopped by the 10-an-hour email limit.
    const statuses = [];
    for (let i = 0; i < 14; i++) statuses.push((await fetch(BASE + '/r/' + rid + '/api/invite', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': NET + '16.1' }, body: JSON.stringify({ who: 'mark', via: 'link' }) })).status);
    rec('Link asked for 14 times in an hour from one address: all answered', statuses.every(s => s === 200), statuses.join(','));
  }

  await b.close();
  const fails = results.filter(r => !r.ok);
  console.log(`\n${results.length - fails.length} of ${results.length} passed`);
  fs.writeFileSync(STATE_DIR + '/results.json', JSON.stringify(results, null, 1));
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('SUITE CRASH', e); process.exit(2); });
