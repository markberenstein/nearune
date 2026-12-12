const { page } = require('./lib.cjs');
async function makeInvite(b, BASE, dev='iPhone 13', opts={}) {
  const p = await page(b, dev, opts);
  await p.goto(BASE+'/new'); await p.click('text=Create room');
  await p.fill('input[placeholder="What your friend calls you"]', 'Inviter');
  await p.fill('input[placeholder^="City"]', 'San Mateo, CA');
  await p.click('text=Continue'); await p.waitForSelector('text=Invite someone to your room', {timeout:30000});
  await p.click('text=Invite someone you know'); await p.waitForTimeout(600);
  await p.click('.picker-overlay button.reg-chip:has-text("Friend")'); await p.waitForTimeout(800);
  // Answering first is optional (Dec 12): Send is on the card either way.
  if (opts.answer !== false) { await p.fill('.picker-overlay textarea', 'Inviter answer'); await p.click('.picker-overlay button:has-text("Save my answer")'); await p.waitForTimeout(800); }
  await p.waitForSelector('.picker-overlay a:has-text("WhatsApp")', {timeout:15000});
  const href = await p.$eval('.picker-overlay a:has-text("WhatsApp")', e => e.href);
  const message = decodeURIComponent(href.split('text=')[1]);
  const room = p.url().match(/\/r\/([a-z0-9]+)/)[1];
  const a = message.match(/https?:\/\/\S+\/a\/\S+/)[0], g = message.match(/https?:\/\/\S+\/g\/\S+/)[0];
  return { p, room, message, a, g, token: a.split('/').pop() };
}
module.exports = { makeInvite };
