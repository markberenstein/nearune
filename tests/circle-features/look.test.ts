// Each member's own sky (Apple WeatherKit first), and the invite card a chat shows.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { generateKeyPairSync } from "node:crypto";
import { act, call, makeGroup, member, state } from "./harness";
import { changeGroup } from "../../src/circle";
import { saveState } from "../../src/storage";
import { handleViciniRoom } from "../../src/vicini-link";

const net = globalThis.fetch, asked: string[] = [];
const apple: Record<string, { code: string; day: boolean; set?: number }> = { "10": { code: "MostlyClear", day: true }, "20": { code: "HeavyRain", day: false }, "30": { code: "Clear", day: false, set: Date.now() }, "40": { code: "Snow", day: true } };
const CITY: Record<string, number> = { Sunnytown: 10, Raintown: 20, Dusktown: 30, Snowtown: 40, Slowtown: 50 };
beforeAll(() => {
  Object.assign(process.env, { VICINI_IN_ROOMS: "on", APPLE_WEATHERKIT_TEAM_ID: "T", APPLE_WEATHERKIT_KEY_ID: "K", APPLE_WEATHERKIT_SERVICE_ID: "S", APPLE_WEATHERKIT_PRIVATE_KEY: generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ type: "pkcs8", format: "pem" }) });
  globalThis.fetch = (async (u: any, o: any) => {
    const url = new URL(String(u?.url || u));
    if (url.hostname === "geocoding-api.open-meteo.com") {
      const d: any = await (await net(u, o)).json(), lat = CITY[(url.searchParams.get("name") || "").split(",")[0].trim()];
      if (lat) d.results.forEach((r: any) => { r.latitude = lat; });
      return Response.json(d);
    }
    if (url.hostname === "weatherkit.apple.com") {
      const lat = url.pathname.split("/")[5]; asked.push(lat);
      if (lat === "50") await new Promise((r) => setTimeout(r, 3200));
      const a = apple[lat] || { code: "Clear", day: true };
      const iso = (n: number) => new Date(n).toISOString(), now = Date.now(), set = a.set ?? now + 4 * 3600000;
      return Response.json({ currentWeather: { temperature: 12, conditionCode: a.code, daylight: a.day, humidity: 0.5 }, forecastDaily: { days: [{ forecastStart: iso(now - 3600000 * 12), forecastEnd: iso(now + 3600000 * 12), sunrise: iso(now - 5 * 3600000), sunset: iso(set) }] } });
    }
    // The other service always says "overcast", so a match proves the sky is Apple's.
    if (url.hostname === "api.open-meteo.com") return Response.json({ current: { time: "2026-12-15T10:00", temperature_2m: 1, weather_code: 3, is_day: 1 } });
    return net(u, o);
  }) as any;
});
afterAll(() => { globalThis.fetch = net; for (const k of ["VICINI_IN_ROOMS", "APPLE_WEATHERKIT_TEAM_ID", "APPLE_WEATHERKIT_KEY_ID", "APPLE_WEATHERKIT_SERVICE_ID", "APPLE_WEATHERKIT_PRIVATE_KEY"]) delete process.env[k]; });

test("every member has Apple's sky for their own city, and the icon matches it", async () => {
  const ps = await makeGroup(["Sun", "Rain", "Dusk", "Snow"], "friends", [], ["Sunnytown, CA, US", "Raintown, CA, US", "Dusktown, CA, US", "Snowtown, CA, US"]);
  const skies: string[] = [];
  for (const viewer of ps) {
    const s = await state(viewer), w = ps.map((p) => member(s, p).weather);
    expect(w.map((x) => [x.code, x.phase])).toEqual([[0, "day"], [61, "night"], [0, "dusk"], [71, "day"]]);
    expect(w[0].temp).toBe(54); // Apple's 12 degrees C, not the other service's 1
    expect(new Set(w.map((x) => x.sky.top + x.sky.bottom)).size).toBe(4); skies.push(JSON.stringify(w.map((x) => x.sky)));
  }
  expect(new Set(skies).size).toBe(1); // everyone sees the same sky for the same person
  for (const lat of ["10", "20", "30", "40"]) expect(asked).toContain(lat);
});
test("someone traveling has the sky of the city they're in, like their clock", async () => {
  await saveState("roomsky", (s: any) => { s.people = { mark: { name: "T", location: "Sunnytown, CA, US", language: "English", confirmed: true, tz: "America/Los_Angeles", travelLocation: "Raintown, CA, US", travelTz: "Europe/Lisbon" }, nikita: { name: "P", location: "Snowtown, CA, US", language: "English", confirmed: true, tz: "America/Chicago" } }; });
  const [a, b] = await makeGroup(["Trav", "Ben"], "friends", [], ["Sunnytown, CA, US", "Snowtown, CA, US"]); expect(member(await state(b), a).weather.code).toBe(0);
  const code = ((await handleViciniRoom("roomsky", { who: "mark", action: "code" }, "https://nearune.test")) as any).body.code; await act(a, "nearune", { code });
  expect(member(await state(b), a).weather.code).toBe(61);
});
test("a slow lookup is asked for again, then shows", async () => {
  const [a] = await makeGroup(["Slow"], "friends", [], ["Slowtown, CA, US"]); const first = await state(a);
  expect(first.members[0].weather === null ? first.pending : true).toBe(true); await Bun.sleep(1200);
  const s = await state(a); expect(s.members[0].weather.sky.top).toBeTruthy(); expect(s.pending).toBe(false);
}, 20000);

test("an invite link shows Vicini's own card: rings, name, and the group's name, safely", async () => {
  const [a] = await makeGroup(['Ana "Q"']); await changeGroup(a.id, (g) => { g.name = '<b>Crew</b> & "co"'; });
  const path = new URL((await state(a)).invite).pathname, html = await (await call("GET", path)).text(), head = html.split("</head>")[0];
  expect(head).toContain('property="og:title" content="Join &lt;b&gt;Crew&lt;/b&gt; &amp; &quot;co&quot; on Vicini"'); expect(head).toContain('property="og:site_name" content="Vicini"'); expect(head).not.toContain("<b>Crew");
  expect(head).toContain("invited you."); const img = head.match(/og:image" content="([^"]+)"/)![1];
  const card = await call("GET", new URL(img).pathname); expect(card.headers.get("content-type")).toBe("image/png"); const png = new Uint8Array(await card.arrayBuffer()); expect([...png.slice(1, 4)]).toEqual([80, 78, 71]); expect(new DataView(png.buffer).getUint32(16)).toBe(1200); expect(new DataView(png.buffer).getUint32(20)).toBe(630); // the drawn card, not the plain icon
  expect((await call("GET", "/vicini/icon.png")).headers.get("content-type")).toBe("image/png");
  await act(a, "newlink"); const old = (await (await call("GET", path)).text()).split("</head>")[0]; expect(old).not.toContain("Crew"); expect(old).toContain("Vicini by Nearune"); // a replaced link names nobody
});
