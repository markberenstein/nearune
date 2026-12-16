// The "which city?" list: half-typed and misspelled names, from a small fake index.
import { beforeAll, afterAll, expect, test } from "bun:test";
import { call } from "./harness";

const P = (name: string, admin1: string, country_code: string, population: number, feature_code = "PPL") => ({ name, admin1, country: country_code === "US" ? "United States" : country_code === "DE" ? "Germany" : "France", country_code, population, feature_code });
const INDEX = [P("Pleasanton", "Texas", "US", 10000), P("Pleasanton", "California", "US", 79510), P("Pleasant Grove", "Utah", "US", 38052), P("Greenville", "South Carolina", "US", 64579),
  P("Pleasant County", "Ohio", "US", 900000, "ADM2"), P("Munich", "Bavaria", "DE", 1260391, "PPLA"), P("Münchenstein", "Baselland", "CH", 12000), P("France", "Idaho", "US", 5), P("Paris", "Île-de-France", "FR", 2138551, "PPLC"), P("Paris 15 Vaugirard", "Île-de-France", "FR", 229713), P("Paris", "Texas", "US", 24782)];
const ALSO: Record<string, string[]> = { Greenville: ["pleas"], Munich: ["munch"] };
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const before = globalThis.fetch; let down = false, asked = 0;
beforeAll(() => {
  globalThis.fetch = (async (u: any, o: any) => {
    const url = new URL(String(u?.url || u));
    if (!url.host.startsWith("geocoding-api")) return before(u, o);
    asked++;
    if (down) return new Response("", { status: 503 });
    const q = plain(url.searchParams.get("name") || "");
    return Response.json({ results: INDEX.filter((p) => plain(p.name).startsWith(q) || (ALSO[p.name] || []).some((a) => q.startsWith(a))) });
  }) as any;
});
afterAll(() => { globalThis.fetch = before; });
const ask = async (q: string) => { const r = await call("GET", "/circle/api/places?q=" + encodeURIComponent(q)); expect(r.status).toBe(200); const d = await r.json(); return { list: d.places.map((p: any) => p.label), suggested: d.suggested }; };

test("a half-typed city is offered, the biggest first", async () => {
  const r = await ask("Pleas");
  expect(r).toEqual({ list: ["Pleasanton, CA, US", "Pleasant Grove, UT, US", "Pleasanton, TX, US"], suggested: false });
  expect((await ask("Pari")).list).toEqual(["Paris, FR", "Paris, TX, US"]);
});
test("what follows the city narrows it, with or without a comma", async () => {
  for (const q of ["Pleasanton, TX", "Pleasanton, Tex", "Pleasanton TX", "Pleasanton, TX, US"]) expect((await ask(q)).list).toEqual(["Pleasanton, TX, US"]);
});
test("a misspelling still finds it", async () => {
  for (const q of ["Pleasenton", "Pleasebton", "Please"]) { const r = await ask(q); expect(r.list[0]).toBe("Pleasanton, CA, US"); expect(r.suggested).toBe(true); }
});
test("a city's own name for itself", async () => { expect((await ask("München")).list[0]).toBe("Munich, DE"); });
test("countries, single letters and nonsense offer nothing", async () => { for (const q of ["France", "La", "x", "", "qzxwv"]) expect((await ask(q)).list).toEqual([]); });
test("the index being down gives an empty list, not an error, and isn't remembered", async () => {
  down = true; expect((await ask("Greenv")).list).toEqual([]); down = false;
  expect((await ask("Greenv")).list).toEqual(["Greenville, SC, US"]);
  const n = asked; await ask("Greenv"); expect(asked).toBe(n);
});
