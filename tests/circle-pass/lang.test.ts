import { expect, test } from "bun:test";
import { LANG_CODES, cleanLang, langFromNearune, localize } from "../../src/circle-lang";
test("language codes", () => {
  expect(["es-MX", "EN_us", "pt-BR", "zh-Hant-TW", "nb-NO", "fil-PH", "iw"].map(cleanLang)).toEqual(["es", "en", "pt", "zh", "no", "tl", "he"]);
  for (const x of ["", "xx", "tlh", "gib", null, "<script>"]) expect(cleanLang(x)).toBe("");
  expect(langFromNearune("Hindi")).toBe("hi"); expect(langFromNearune("Klingon")).toBe(""); expect(langFromNearune(undefined)).toBe("");
  expect(LANG_CODES.length).toBe(35);
});
test("no translator reachable: everything still shows, in the original", async () => {
  const real = globalThis.fetch; globalThis.fetch = (async () => { throw new Error("down"); }) as any;
  try {
    const a = [{ mid: "a", name: "A", text: "hola amigos mios", at: "" }, { mid: "b", name: "B", text: "mine", at: "" }];
    const r = await localize("fr", "How are you?", a, () => "es", "b", [{ you: "You?", them: "And {star}?", choices: ["a", "b", "c", "d"] }]);
    expect(r.pending).toBe(true); expect(r.question).toBe("How are you?"); expect(r.answers).toEqual(a); expect(r.game![0].them).toBe("And {star}?"); expect(r.game![0].choices).toEqual(["a", "b", "c", "d"]);
  } finally { globalThis.fetch = real; }
}, 15000);
test("translated, mine left alone, same language left alone, name slot kept", async () => {
  const real = globalThis.fetch, asked: string[] = []; process.env.ANTHROPIC_API_KEY = "x";
  globalThis.fetch = (async (u: any, o: any) => {
    const url = String(u);
    if (url.includes("anthropic")) { const lines = JSON.parse(JSON.parse(o.body).messages[0].content.split("Lines:\n")[1]); asked.push(JSON.stringify(lines)); return Response.json({ content: [{ text: JSON.stringify(lines.map((x: string) => "DE " + x)) }] }); }
    const q = new URL(url).searchParams.get("q") || ""; asked.push(q);
    return Response.json([[[q.includes("schon") ? q : "DE " + q, q]], null, q.includes("schon") ? "de" : "en"]);
  }) as any;
  try {
    const r = await localize("de", "Unique q?", [{ mid: "a", name: "Cindy", text: "hello there", at: "" }, { mid: "c", name: "Jo", text: "schon gut", at: "" }, { mid: "b", name: "Me", text: "my own words", at: "" }], () => "en", "b", [{ you: "You x?", them: "And {star} x?", choices: ["a1", "b1", "c1", "d1"] }]);
    expect(r.pending).toBe(false); expect(r.question).toBe("DE Unique q?"); expect(r.answers!.map((x: any) => x.tr)).toEqual(["DE hello there", undefined, undefined]);
    expect(r.game![0].them).toBe("DE And {star} x?"); expect(asked.join()).not.toContain("my own words"); expect(asked.join()).not.toContain("Cindy");
  } finally { globalThis.fetch = real; delete process.env.ANTHROPIC_API_KEY; }
});
