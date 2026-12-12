// Phone-size layout and contrast audit of every invite screen (Dec 11, 2026).
// Walks the inviter and the friend through the invite flow on small phone screens
// and fails if (a) any button, link, field or heading cannot be reached (a popup
// taller than the screen that does not scroll), or (b) any text or placeholder is
// under 4.5:1 contrast (3:1 for large bold text). Run by run.sh after suite.cjs.
//   LOOK=light|dark   SIZES=SE (only the small screen) or unset (two sizes)
const { chromium, page } = require('./lib.cjs');
const BASE = process.env.BASE || 'http://localhost:8801';
const OUT = process.env.STATE_DIR ? process.env.STATE_DIR + '/layout-audit-' + (process.env.LOOK || 'light') : null; if (OUT) require('fs').mkdirSync(OUT, { recursive: true });
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
const findings=[];
const AUD = () => {
  const out={unreachable:[],contrast:[],clipped:[]};
  const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>1&&r.height>1&&s.visibility!=='hidden'&&s.display!=='none'&&+s.opacity>0.05;};
  const lab=e=>(e.tagName.toLowerCase()+(e.className&&typeof e.className==='string'?'.'+e.className.trim().split(/\s+/).join('.'):'')+' "'+((e.innerText||e.placeholder||e.value||'')+'').trim().slice(0,40)+'"');
  // top-most overlay scope: if a fixed full-screen overlay is open, only it is interactive
  const overlays=[...document.querySelectorAll('body *')].filter(e=>{const s=getComputedStyle(e);if(s.position!=='fixed'||!vis(e))return false;const r=e.getBoundingClientRect();return r.width>=innerWidth*0.95&&r.height>=innerHeight*0.9&&s.pointerEvents!=='none'&&(+s.zIndex||0)>=0&&e.children.length>0&&e.innerText.trim().length>0;});
  let scope=document.body; if(overlays.length){scope=overlays.sort((a,b)=>(+getComputedStyle(b).zIndex||0)-(+getComputedStyle(a).zIndex||0))[0];}
  out.scope=scope===document.body?'page':lab(scope).slice(0,60);
  // reachability
  const inter=[...scope.querySelectorAll('a,button,input,textarea,select')].filter(vis);
  for(const e of inter){ e.scrollIntoView({block:'center'}); const r=e.getBoundingClientRect(); const fr=(getComputedStyle(e).display==='inline'&&e.getClientRects()[0])||r; const cx=Math.min(innerWidth-1,Math.max(0,fr.left+fr.width/2)), cy=fr.top+fr.height/2; const hit=document.elementFromPoint(cx,cy); const ok=r.top>=-1&&r.bottom<=innerHeight+1&&hit&&(hit===e||e.contains(hit)||hit.contains(e)&&hit.closest('label,a,button')===e.closest('label,a,button')); if(!ok) out.unreachable.push(lab(e)+' top='+Math.round(r.top)+' bottom='+Math.round(r.bottom)+' vh='+innerHeight+(hit&&!(hit===e||e.contains(hit))?' covered-by '+lab(hit).slice(0,50):'')); }
  // text blocks reachable too (headings/paragraphs in an overlay)
  if(scope!==document.body){ for(const e of scope.querySelectorAll('h1,h2,h3,p,.reg-label')){ if(!vis(e))continue; e.scrollIntoView({block:'center'}); const r=e.getBoundingClientRect(); if(r.top<-1||r.bottom>innerHeight+1) out.clipped.push(lab(e)+' top='+Math.round(r.top)+' bottom='+Math.round(r.bottom)); } }
  // contrast
  const parse=c=>{const m=c.match(/rgba?\(([^)]+)\)/);if(!m)return null;const p=m[1].split(/[, /]+/).map(Number);return [p[0],p[1],p[2],p.length>3?p[3]:1];};
  const lum=c=>{const f=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)};return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2]);};
  const over=(a,b)=>{const al=a[3];return [a[0]*al+b[0]*(1-al),a[1]*al+b[1]*(1-al),a[2]*al+b[2]*(1-al),1];};
  const bgOf=e=>{const layers=[];let n=e,grad=false;while(n&&n.nodeType===1){const s=getComputedStyle(n);if(s.backgroundImage&&s.backgroundImage!=='none')grad=true;const c=parse(s.backgroundColor);if(c&&c[3]>0){layers.push(c);if(c[3]>=0.999&&!grad)break;}n=n.parentElement;}
    if(grad&&!(layers.length&&layers[0][3]>=0.9))return null; let base=[255,255,255,1]; for(let i=layers.length-1;i>=0;i--)base=over(layers[i],base); return base;};
  const opac=e=>{let o=1,n=e;while(n&&n.nodeType===1){o*=+getComputedStyle(n).opacity;n=n.parentElement;}return o;};
  const seen=new Set();
  const check=(e,fgc,what)=>{const bg=bgOf(e);if(!bg||!fgc)return;const fg=over([fgc[0],fgc[1],fgc[2],fgc[3]*opac(e)],bg);const L1=lum(fg),L2=lum(bg);const r=(Math.max(L1,L2)+.05)/(Math.min(L1,L2)+.05);const s=getComputedStyle(e);const px=parseFloat(s.fontSize),bold=+s.fontWeight>=700;const need=(px>=24||(px>=18.66&&bold))?3:4.5;if(r<need){const k=what+lab(e);if(!seen.has(k)){seen.add(k);out.contrast.push(r.toFixed(2)+':1 (needs '+need+') '+what+lab(e)+(e.disabled?' [disabled]':''));}}};
  const w=document.createTreeWalker(scope,NodeFilter.SHOW_TEXT);let t;while((t=w.nextNode())){if(!t.nodeValue.trim())continue;const e=t.parentElement;if(!e||!vis(e)||['SCRIPT','STYLE','OPTION'].includes(e.tagName))continue;if(e.closest('.mud-room'))continue;check(e,parse(getComputedStyle(e).color),'');}
  for(const e of scope.querySelectorAll('input,textarea')){if(!vis(e)||!e.placeholder||e.value)continue;check(e,parse(getComputedStyle(e,'::placeholder').color),'placeholder ');}
  return out; };
const LOOK=process.env.LOOK||'light';
async function audit(p,label){ await p.waitForTimeout(700); const r=await p.evaluate(AUD).catch(e=>({err:String(e)})); const n=(r.unreachable||[]).length+(r.contrast||[]).length+(r.clipped||[]).length; console.log((n?'ISSUES ':'CLEAN  ')+label+' ['+(r.scope||r.err)+']'); for(const k of ['unreachable','clipped','contrast']) for(const x of (r[k]||[])) { console.log('    '+k+': '+x); findings.push(label+' | '+k+' | '+x);} if(OUT) await p.screenshot({path:OUT+'/'+label.replace(/[^a-z0-9]+/gi,'_')+'.png'}).catch(()=>{}); if(p.errors&&p.errors.length){console.log('    script errors: '+p.errors.join(' | '));findings.push(label+' | script error | '+p.errors.join(' | ')); p.errors.length=0;} }
(async()=>{
  const b=await chromium.launch();
  for(const [dn,vp] of (process.env.SIZES==='SE'?[['SE',{width:375,height:553}]]:[['SE',{width:375,height:553}],['i13',{width:390,height:664}]])){
    const mk=async(extra={})=>{const p=await page(b,'iPhone 13',{ua:IPHONE_UA,...extra}); await p.setViewportSize(vp); if(LOOK==='dark') await p.emulateMedia({colorScheme:'dark'}); return p;};
    const p=await mk();
    await p.goto(BASE+'/new'); await audit(p,dn+' 01 new room page');
    await p.click('text=Create room'); await p.waitForTimeout(1500); await audit(p,dn+' 02 sign-up form');
    await p.fill('input[placeholder="What your friend calls you"]','Inviter'); await p.fill('input[placeholder^="City"]','San Mateo, CA');
    await p.click('text=Continue'); await p.waitForSelector('text=Invite someone to your room',{timeout:30000}).catch(()=>{}); await audit(p,dn+' 03 start choice');
    await p.click('text=Invite someone you know'); await audit(p,dn+' 04 invite card pick who');
    await p.click('.picker-overlay button.reg-chip:has-text("Friend")'); await p.waitForTimeout(900);
    // Who it's for can be switched until the answer is saved (Dec 11: the first tap locked it).
    { await p.click('.picker-overlay button.reg-chip:has-text("Family")').catch(()=>{}); await p.waitForTimeout(1200); const fam=await p.locator('.picker-overlay button.reg-chip:has-text("Family")').innerText().catch(()=>''); await p.click('.picker-overlay button.reg-chip:has-text("Friend")').catch(()=>{}); await p.waitForTimeout(1200); const fr=await p.locator('.picker-overlay button.reg-chip:has-text("Friend")').innerText().catch(()=>''); const ok=/\u2713/.test(fam)&&/\u2713/.test(fr); console.log((ok?'CLEAN  ':'ISSUES ')+dn+' 04b who-it-is-for can be switched before answering'); if(!ok) findings.push(dn+' 04b | switch | could not change who the invite is for (Family: "'+fam+'", Friend: "'+fr+'")'); }
    await audit(p,dn+' 05 invite card answer first');
    await p.fill('.picker-overlay textarea','Inviter answer'); await p.click('.picker-overlay button:has-text("Save my answer")');
    await p.waitForSelector('.picker-overlay a:has-text("WhatsApp")',{timeout:15000}).catch(()=>{}); await audit(p,dn+' 06 invite card send');
    { const locked=await p.evaluate(()=>[...document.querySelectorAll('.picker-overlay button.reg-chip')].every(c=>c.disabled)); console.log((locked?'CLEAN  ':'ISSUES ')+dn+' 06a who-it-is-for is locked once the answer is saved'); if(!locked) findings.push(dn+' 06a | switch | who-it-is-for still changeable after the answer was saved'); }
    // The card must keep its scroll place through the app's redraws (Dec 11: it jumped back to the top).
    { const before=await p.evaluate(()=>{const o=document.querySelector('.picker-overlay'); if(!o) return -1; o.scrollTop=1e6; return o.scrollTop;}); await p.waitForTimeout(9000); const after=await p.evaluate(()=>{const o=document.querySelector('.picker-overlay'); return o?o.scrollTop:-1;}); const ok=before>0&&Math.abs(after-before)<=2; console.log((ok?'CLEAN  ':'ISSUES ')+dn+' 06b invite card keeps its scroll place (before '+before+', after '+after+')'); if(!ok) findings.push(dn+' 06b | scroll | invite card jumped from '+before+' to '+after+' after a redraw'); }
    const href=await p.$eval('.picker-overlay a:has-text("WhatsApp")',e=>e.href).catch(()=>''); const msg=decodeURIComponent((href.split('text=')[1])||''); const a=(msg.match(/https?:\/\/\S+\/a\/\S+/)||[])[0], g=(msg.match(/https?:\/\/\S+\/g\/\S+/)||[])[0];
    // share sheet fails -> Didn't send it card
    await p.evaluate(()=>{Object.defineProperty(navigator,'share',{configurable:true,value:()=>Promise.reject(new DOMException('x','AbortError'))});});
    await p.waitForTimeout(7000); await audit(p,dn+' 07 invite card send (share sheet phone)');
    // Dec 12: one big Send invite button (class invite-send-big) on the full-screen card.
    const btn=p.locator('.picker-overlay button.invite-send-big').last();
    if(await btn.count()){ await btn.click().catch(()=>{}); await p.waitForTimeout(1200); await audit(p,dn+' 08 didnt send it card');
      const hasLater=await p.locator('.picker-overlay button.invite-later').count(), hasCopy=await p.locator('.picker-overlay button.invite-copy').count(); console.log(((hasLater&&hasCopy)?'CLEAN  ':'ISSUES ')+dn+' 08a didnt-send-it card has Copy link and Send it later'); if(!(hasLater&&hasCopy)) findings.push(dn+' 08a | missing | Copy link or Send it later missing on the didnt-send-it card');
      const x=p.locator('button:has-text("Not now"), button:has-text("Maybe later")').first(); if(await x.count()) await x.click().catch(()=>{}); await p.waitForTimeout(1500);
      // "Not now" goes to the room (Dec 12: the full-screen step used to come straight back).
      const still=await p.locator('.picker-overlay').count(); console.log((still?'ISSUES ':'CLEAN  ')+dn+' 08b not now lands in the room'); if(still) findings.push(dn+' 08b | trap | full-screen invite step came back after Not now'); await audit(p,dn+' 08c room after send later');
    } else { console.log('    no share button found'); findings.push(dn+' 08 | missing | no big Send invite button on invite card'); }
    const cp=p.locator('button:has-text("Copy link")').first(); if(await cp.count()){ await cp.click().catch(()=>{}); await p.waitForTimeout(2500); await audit(p,dn+' 09 after copy'); }
    const x2=p.locator('button:has-text("Not now"), button:has-text("Maybe later")').first(); if(await x2.count()) await x2.click().catch(()=>{});
    await p.reload(); await p.waitForTimeout(4000); await audit(p,dn+' 10 room after sending (not opened yet)');
    await p.goto(BASE+'/home'); await p.waitForTimeout(2500); await audit(p,dn+' 11 home rooms');
    // friend side
    if(a){ const f=await mk(); await f.route(/apps\.apple\.com|play\.google\.com|itunes\.apple\.com/,r=>r.fulfill({status:200,contentType:'text/html',body:'<html>STORE</html>'})); await f.goto(a).catch(()=>{}); await f.waitForTimeout(2500); await audit(f,dn+' 12 friend iPhone store page'); 
      const jb=f.locator('a:has-text("browser"), button:has-text("browser")').first(); if(await jb.count()){ await jb.click().catch(()=>{}); await f.waitForTimeout(3500); await audit(f,dn+' 13 friend join form in browser'); const nm=f.locator('input[placeholder="Your name"]'); if(await nm.count()){ await nm.fill('Friend'); await f.click('button:has-text("Join")').catch(()=>{}); await f.waitForTimeout(4000); await audit(f,dn+' 14 friend joined room'); } } else {console.log('    no browser fallback link');findings.push(dn+' 12 | missing | no join-in-browser link');}
      await p.reload(); await p.waitForTimeout(4000); await audit(p,dn+' 15 inviter room after friend joined'); }
    if(g){ const f2=await page(b,'Pixel 5',{ua:ANDROID_UA}); await f2.setViewportSize({width:360,height:560}); await f2.route(/apps\.apple\.com|play\.google\.com|itunes\.apple\.com/,r=>r.fulfill({status:200,contentType:'text/html',body:'<html>STORE</html>'})); await f2.goto(g).catch(()=>{}); await f2.waitForTimeout(2500); await audit(f2,dn+' 16 friend Android store page (link already used)'); }
  }
  console.log('\nLayout audit ('+LOOK+'): '+(findings.length?findings.length+' problem(s)':'all screens clean'));
  await b.close(); process.exit(findings.length?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
