// Vicini: what the sample members do in a store reviewer's demo group
// (VICINI_DEMO_GROUPS, see circle.ts), so every page has something on it on
// any day: a shared picture each, a puzzle with pieces already open, and
// Never Have I Ever answers. The pictures are simple drawings in
// src/vicini-demo. A real person using a sample member's phone is never
// overwritten.
import { join } from "node:path";
import { dayOf, type Group } from "./circle";
import { advance } from "./circle-puzzle";
import { deal } from "./circle-nhie";

const CAPTIONS = ["Sunday evening, in colors.", "Painted the beach from memory.", "My kind of morning."];
const PUZZLES = ["Lighthouse", "Hot air balloon", "Sailboat"];
const OPEN_PIECES = 8;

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
  const cur = g.puzzle?.current;
  if (sample[0] && g.members[sample[0]] && (!cur || (cur.demo !== undefined && cur.start !== day))) {
    const p = (g.puzzle ||= { queue: [], solved: 0 });
    if (p.queue.length) advance(g, day);
    else { const k = (n + p.solved) % 3; p.current = { id: crypto.randomUUID(), by: sample[0], question: "What's in this picture?", answer: PUZZLES[k], demo: k, start: day, bonus: OPEN_PIECES, guesses: [] }; }
    changed = true;
  }
  if (!g.nhie) { deal(g, day); changed = true; }
  sample.forEach((mid, i) => { if (g.members[mid] && !g.nhie!.votes[mid]) { g.nhie!.votes[mid] = (g.nhie!.round + i) % 2 ? "have" : "never"; changed = true; } });
  return changed;
}
