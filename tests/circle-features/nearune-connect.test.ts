import { afterAll, beforeAll, expect, test } from "bun:test";
import { act, makeGroup } from "./harness";
import { buildConnectPage, APPS } from "../../src/nearune-connect";
import { handleViciniRoom } from "../../src/vicini-link";
import { saveState } from "../../src/storage";

// Nearune Connect (src/nearune-connect.ts): the one-tap page hands the sibling
// app the same code the room's "Get a code" button gives, and the app redeems
// it exactly like a typed code.
const scripts = (html: string) => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
beforeAll(() => { process.env.VICINI_IN_ROOMS = "on"; }); afterAll(() => { delete process.env.VICINI_IN_ROOMS; });

test("only known apps and a sane state get a page; the page parses and goes back to the app's own link", () => {
  for (const [app, state] of [["nope", "abcdefgh1234"], ["vicini", "short"], ["vicini", "<script>x</script>"], ["__proto__", "abcdefgh1234"], ["vicini", ""]]) expect(buildConnectPage(app, state)).toBeNull();
  const html = buildConnectPage("vicini", "abcdefgh1234")!;
  expect(html).toContain('"ret":"vicini://connect"'); expect(html).toContain(APPS.vicini.shares);
  for (const s of scripts(html)) expect(() => new Function(s)).not.toThrow();
});

test("on only when Vicini is on in rooms", () => {
  expect(buildConnectPage("vicini", "abcdefgh1234")).toContain('"live":true');
  process.env.VICINI_IN_ROOMS = "off"; expect(buildConnectPage("vicini", "abcdefgh1234")).toContain('"live":false');
  process.env.VICINI_IN_ROOMS = "on";
});

test("the code the page asks for connects the person's Vicini card", async () => {
  await saveState("connectroom", (s: any) => { s.people = { mark: { name: "Ana", location: "San Mateo, CA, US", language: "English", confirmed: true, tz: "America/Los_Angeles" }, nikita: { name: "Ben", location: "Austin, TX, US", language: "English", confirmed: true, tz: "America/Chicago" } }; });
  // What the page sends: POST <room>/api/vicini { who, action: "code" }
  const code = (await handleViciniRoom("connectroom", { who: "mark", action: "code" }, "https://nearune.test")).body.code;
  expect(code).toMatch(/^[A-Z2-9]{6}$/);
  const [a] = await makeGroup(["Ana", "Cy"]);
  expect((await act(a, "nearune", { code })).d.connect.connected).toBe(true);
});
