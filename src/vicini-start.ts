// nearune.ai/start — where Vicini's "Want something just for two?" lands.
// The name and city come after the # in the link, so they stay on the person's
// own phone: they're never sent to the server or written in its logs.
export function buildStartPage(): string {
  return String.raw`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Nearune: just the two of you</title><meta name="robots" content="noindex">
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;font-family:Manrope,system-ui,sans-serif;background:linear-gradient(180deg,#0B1230,#2A3570 70%,#5A4A7A);color:#fff;display:flex;align-items:center;justify-content:center;padding:24px 20px}
main{max-width:400px;width:100%;text-align:center}h1{font-size:1.8rem;line-height:1.2;margin:0 0 12px;overflow-wrap:anywhere}p{line-height:1.5;margin:0 0 20px;color:#E4E7F7}
a.b{display:block;text-decoration:none;border-radius:999px;padding:15px 20px;font-weight:800;margin:0 0 12px}.p{background:#FFCF66;color:#1B1F3B}.s{border:1px solid #AEB6DD;color:#fff}.n{font-size:.88rem;margin-top:16px}
</style></head><body><main>
<h1 id="t">Just the two of you</h1>
<p>Nearune is a private room for two: one question a day, your photos, and your voices. Your Vicini group stays as it is.</p>
<a class="b p" id="app" href="https://apps.apple.com/app/id6815887440">Get the Nearune app</a>
<a class="b p" id="app2" hidden href="https://play.google.com/store/apps/details?id=com.nearune.app">Get Nearune on Google Play</a>
<a class="b s" id="web" href="/home?invite=1">Start in the browser</a>
<p class="n" id="n">In the browser, your name and city are already filled in. Nearune is free, and Vicini works the same without it.</p>
</main><script>
(function(){
  var q=new URLSearchParams((location.hash||"").slice(1)),ua=navigator.userAgent||"";
  var name=(q.get("n")||"").trim().slice(0,40),city=(q.get("c")||"").trim().slice(0,80),who=(q.get("w")||"").trim().slice(0,40),lang=(q.get("l")||"").trim().slice(0,40);
  if(who){document.getElementById("t").textContent="Just you and "+who;document.title="Nearune: just you and "+who;}
  // Never overwrite what they already use on Nearune.
  try{if(name&&city&&!localStorage.getItem("nearuneProfile"))localStorage.setItem("nearuneProfile",JSON.stringify({name:name,location:city,language:lang}));}catch(e){}
  // Opened inside the Nearune app (nearune.ai/j/start is its app link): no
  // download buttons, straight to starting a room for two.
  var inApp=false;try{inApp=!!(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform());}catch(e){}
  if(inApp){location.replace("/home?invite=1");return;}
  if(!(name&&city))document.getElementById("n").textContent="Nearune is free, and Vicini works the same without it.";
  var apple=document.getElementById("app"),play=document.getElementById("app2");
  if(/android/i.test(ua)){apple.hidden=true;apple.style.display="none";play.hidden=false;}
  else{play.style.display="none";}
  if(!/android|iphone|ipad|ipod/i.test(ua)){play.hidden=false;play.style.display="block";apple.textContent="Get Nearune on the App Store";}
  try{history.replaceState(null,"",location.pathname);}catch(e){}
})();
</script></body></html>`;
}
