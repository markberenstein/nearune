// Vicini: what the sample members do in a store reviewer's demo group
// (VICINI_DEMO_GROUPS, see circle.ts), so every page has something on it on
// any day: a shared picture each, a puzzle with pieces already open, and
// Never Have I Ever answers. The pictures are simple drawings in
// src/vicini-demo. A real person using a sample member's phone is never
// overwritten.
import { join } from "node:path";
import { dayOf, type Group } from "./circle";
import { pickFrom, startRound } from "./circle-puzzle";
import { deal } from "./circle-nhie";

const CAPTIONS = ["Sunday evening, in colors.", "Painted the beach from memory.", "My kind of morning."];
const PUZZLES = ["Lighthouse", "Hot air balloon", "Sailboat"];
const OPEN_PIECES = 8, REAL_WAIT = 600000;

export function demoPicture(kind: "photo" | "puzzle", n: number): Response {
  return new Response(Bun.file(join(import.meta.dir, "vicini-demo", kind + ((n % 3) + 1) + ".jpg")), { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=3600" } });
}

/** Returns true if it changed anything. */
export function demoTick(g: Group, sample: string[]): boolean {
  const day = dayOf(g), n = Math.round(Date.parse(day) / 86400000);
  let changed = false;
  sample.slice(0, 3).forEach((mid, i) => {
    const m = g.members[mid];
    if (!m || (m.share && (m.share.demo === undefined || dayOf(g, Date.parse(m.share.at)) === day))) return;
    m.share = { at: new Date().toISOString(), caption: CAPTIONS[(n + i) % 3], demo: (n + i) % 3 };
    changed = true;
  });
  // The sample members load pictures at once, so there's always one to guess. A
  // real person gets the turn only when they started the round and were picked
  // themselves, for ten minutes: never someone who may have gone home.
  const p = g.puzzle, cur = p?.current, l = p?.loader;
  const theirs = !!l?.asked && !sample.includes(l.mid) && !!g.members[l.mid] && Date.now() - Date.parse(l.at) < REAL_WAIT;
  if (cur ? cur.demo !== undefined && cur.start !== day : !theirs) {
    if (cur) p!.last = cur.by;
    const here = sample.filter((m) => g.members[m]), by = l && here.includes(l.mid) ? l.mid : pickFrom(g, here) || here[0];
    if (by) {
      const k = (n + (p?.solved || 0)) % 3;
      if (p) delete p.bonus;
      startRound(g, { id: crypto.randomUUID(), by, question: "What's in this picture?", answer: PUZZLES[k], demo: k }, day, OPEN_PIECES);
      changed = true;
    }
  }
  if (!g.nhie) { deal(g, day); changed = true; }
  sample.forEach((mid, i) => { if (g.members[mid] && !g.nhie!.votes[mid]) { g.nhie!.votes[mid] = (g.nhie!.round + i) % 2 ? "have" : "never"; changed = true; } });
  return changed;
}
