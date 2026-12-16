import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { act, call, dataUrl, eleven, jpeg, joinGroup, makeGroup, member, state, type Phone } from "./harness";
import { changeGroup, dayOf, readGroup } from "../../src/circle";
import { shiftDay } from "../../src/circle-days";

const demo = async (id: string, n: number, f: () => Promise<void>) => { process.env.VICINI_DEMO_GROUPS = id + ":" + n; try { await f(); } finally { delete process.env.VICINI_DEMO_GROUPS; } };
const get = async (p: Phone, a: string) => (await act(p, a, undefined, "GET")).d;
const bytes = async (p: Phone, a: string) => { const r = await call("GET", "/circle/api/g/" + p.id + "/" + a, undefined, p); return { status: r.status, n: (await r.arrayBuffer()).byteLength }; };

test("demo group: photo, puzzle, Never Have I Ever and the photo invitation, for every reviewer on any day", async () => {
  for (const type of ["friends", "thruple"]) {
    const names = type === "thruple" ? ["Sam", "Lee"] : ["Sam", "Lee", "Kim", "Jo"]; const ps = await makeGroup(names, type); const token = (await state(ps[0])).invite.split("/j/")[1];
    await demo(ps[0].id, ps.length, async () => {
      for (let visit = 0; visit < 4; visit++) {
        const r = await joinGroup(ps[0].id, token, "Reviewer" + visit);
        const pz = await get(r, "puzzle"); // straight to the puzzle, before the main page
        expect(pz.current).toMatchObject({ canGuess: true, revealed: false, hidden: false }); expect(pz.current.unlocked).toBeGreaterThanOrEqual(8); expect(pz.current.unlocked).toBeLessThan(15); expect((await bytes(r, "puzzle-image?id=" + pz.current.id)).n).toBeGreaterThan(20000);
        const s = await state(r); expect(s.turn).toEqual({ today: r.mid, next: ps[0].mid });
        const m = member(s, ps[0]); expect(m.photoAt).toBeTruthy(); expect(m.photoCaption).toBeTruthy(); expect((await bytes(r, "photo?who=" + ps[0].mid)).n).toBeGreaterThan(20000);
        const n = await get(r, "nhie"); expect(n.tally).toBeNull(); const v = (await act(r, "nhie-vote", { round: n.round, choice: "have" })).d;
        expect(v.tally.have.length + v.tally.never.length).toBeGreaterThanOrEqual(names.length + 1); expect(v.canNext).toBe(true);
        const nx = (await act(r, "nhie-next", { round: n.round })).d; expect(nx.round).toBe(n.round + 1); expect(nx.answered).toBe(names.length);
        if (visit === 1) { // solving it brings up another one
          const answer = (await readGroup(r.id))!.puzzle!.current!.answer; expect((await act(r, "puzzle-guess", { id: pz.current.id, text: answer })).d.current.solvedBy).toBe(r.mid);
          const by = (await readGroup(r.id))!.puzzle!.current!.by; const next = (await act(r, "puzzle-next", { id: pz.current.id })).d;
          if (next.current) { expect(next.current.id).not.toBe(pz.current.id); expect(next.current.by).not.toBe(by); expect(next.current.revealed).toBe(false); } else expect(next.loader.mid).not.toBe(by); // or a real person's turn
        }
        await act(r, "answer", { text: "hello" }); const a = (await state(r)).answers; expect(a.length).toBeGreaterThanOrEqual(names.length + 1);
        await changeGroup(r.id, (g) => { // the next reviewer comes another day
          const old = shiftDay(dayOf(g), -3); if (g.puzzle!.current) g.puzzle!.current.start = old; else g.puzzle!.loader!.at = old + "T12:00:00Z"; for (const x of Object.values(g.members)) if (x.share) x.share.at = old + "T12:00:00Z"; g.nhie!.day = old; delete g.answers[dayOf(g)];
        });
      }
    });
  }
});
test("demo puzzle: a reviewer who left or went home never leaves the next one without a picture", async () => {
  for (let i = 0; i < 12; i++) {
    const [s1, s2, old] = await makeGroup(["Sam", "Lee", "Old"]); const token = (await state(s1)).invite.split("/j/")[1];
    await demo(s1.id, 2, async () => {
      const pz = await get(old, "puzzle"); await changeGroup(s1.id, (g) => { g.puzzle = { solved: 1, loader: { mid: old.mid, at: new Date().toISOString() } }; });
      if (i % 2) await act(old, "leave"); const r = await joinGroup(s1.id, token, "New"); expect((await get(r, "puzzle")).current).toBeTruthy(); expect(pz.current).toBeTruthy(); expect([s1.mid, s2.mid]).toContain((await readGroup(s1.id))!.puzzle!.current!.by);
    });
  }
});
test("a demo group never pauses after its 30 days; other groups still do", async () => {
  const [a, b] = await makeGroup(["Sam", "Rev"]); await changeGroup(a.id, (g) => { g.createdAt = new Date(Date.now() - 40 * 86400000).toISOString(); });
  Object.assign(process.env, { VICINI_BILLING: "on", VICINI_REVENUECAT_SECRET: "x" });
  try { expect((await state(b)).pass.paused).toBe(true); await demo(a.id, 1, async () => { expect((await state(b)).pass).toBeNull(); }); }
  finally { delete process.env.VICINI_BILLING; delete process.env.VICINI_REVENUECAT_SECRET; }
});
test("a demo group never overwrites a real photo, and other groups get nothing", async () => {
  const [a, b] = await makeGroup(["Sam", "Rev"]); await act(a, "photo-upload", { dataUrl: dataUrl(jpeg()), caption: "real" });
  await demo(a.id, 1, async () => { expect(member(await state(b), a).photoCaption).toBe("real"); });
  const [c, d] = await makeGroup(["X", "Y"]); expect(member(await state(d), c).photoAt).toBeNull(); expect((await get(d, "puzzle")).current).toBeNull();
});

test("leaving (or being removed) deletes everything of theirs, everywhere", async () => {
  for (const how of ["leave", "remove"]) {
    eleven.voices.clear(); const [a, z, c] = await makeGroup(["Ana", "Zelda Quux", "Cy"]); const W = "zeldaword";
    await act(a, "answer", { text: "ok" }); await act(z, "answer", { text: W }); await act(a, "comment", { who: z.mid, text: "under hers" }); await act(z, "comment", { who: a.mid, text: W });
    const f = new FormData(); f.set("video", new Blob([new Uint8Array(5000)], { type: "video/mp4" })); f.append("frame", new Blob([jpeg()], { type: "image/jpeg" })); f.set("caption", W);
    expect((await call("POST", "/circle/api/g/" + z.id + "/video-upload", f, z)).status).toBe(200);
    await act(z, "link-share", { url: "https://example.com/" + W, note: W }); await act(z, "voice-record", { dataUrl: "data:audio/m4a;base64," + Buffer.alloc(5000).toString("base64"), agreed: true });
    const turn = (p: Phone) => changeGroup(p.id, (g) => { g.puzzle!.loader = { mid: p.mid, at: new Date().toISOString() }; }); await get(a, "puzzle");
    if (how === "leave") { await turn(z); expect((await act(z, "puzzle-add", { picture: { dataUrl: dataUrl(jpeg()), question: W, answer: W } })).status).toBe(200); }
    else { await turn(a); const mine = (await act(a, "puzzle-add", { picture: { dataUrl: dataUrl(jpeg()), question: "q", answer: "cat" } })).d.current.id; await act(z, "puzzle-guess", { id: mine, text: W }); } await get(z, "nhie"); await act(z, "nhie-vote", { round: 1, choice: "have" });
    await act(z, "push", { kind: "apns", token: "cd".repeat(32) }); await act(c, "block", { who: z.mid, blocked: true }); await Bun.sleep(30);
    const files = () => readdirSync(".").filter((x) => x.includes(a.id)); expect(files().filter((x) => x.includes(z.mid)).length).toBe(2); expect(files().length).toBe(4);
    if (how === "leave") await act(z, "leave"); else await act(a, "remove", { mid: z.mid }); await Bun.sleep(30);
    const left = readFileSync("local-circle-" + a.id + ".json", "utf8");
    for (const x of [W, z.mid, "Quux", "under hers", "cdcd"]) expect(left).not.toContain(x);
    expect(files().length).toBe(how === "leave" ? 1 : 2); expect(eleven.voices.size).toBe(0); // the group, and Ana's own puzzle picture when she loaded it
    expect((await act(z, "state", undefined, "GET")).status).toBe(403);
  }
});
