// The FAQ guide: every question is on both pages, and the game has its new name.
import { expect, test } from "bun:test";
import { FAQ } from "../../src/circle-faq";
import { circleLegalPage } from "../../src/circle-legal";

test("the FAQ and support pages show every question and answer", () => {
  const items = FAQ.flatMap((x) => x.items);
  expect(new Set(items.map((x) => x.id)).size).toBe(items.length);
  for (const page of ["/vicini/faq", "/vicini/support"]) {
    const html = circleLegalPage(page)!;
    for (const x of items) { expect(html).toContain(x.q); expect(html).toContain('id="' + x.id + '"'); }
    expect(html).toContain("Friend Group Trivia");
    expect(html).not.toContain("Third Degree");
    expect(html).toContain('href="/vicini/faq"');
  }
  expect(circleLegalPage("/vicini/other")).toBe(null);
});
