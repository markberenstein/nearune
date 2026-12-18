import { afterAll, beforeAll, expect, test } from "bun:test";
import { act, call, makeGroup, state } from "./harness";

// The admin erase tool: lists first, needs the secret, never touches the reviewers' demo groups,
// and erases a group the same way the last person leaving does.
const erase = (body: any, secret = "s3cret") => call("POST", "/circle/api/admin/erase", body, undefined, { "x-cron-secret": secret });
beforeAll(() => { process.env.CRON_SECRET = "s3cret"; });
afterAll(() => { delete process.env.CRON_SECRET; delete process.env.VICINI_DEMO_GROUPS; delete process.env.VICINI_DUE_GROUPS; });

test("needs the secret", async () => {
  const [a] = await makeGroup(["Ana", "Ben"]);
  expect((await erase({ ids: [a.id], confirm: true }, "wrong")).status).toBe(403);
  expect((await state(a)).members.length).toBe(2);
});

test("lists first, then erases only what was asked, and keeps the demo groups", async () => {
  const [a, b] = await makeGroup(["Ana", "Ben", "Cy"]);
  const [d] = await makeGroup(["Demo1", "Demo2"]);
  const [due] = await makeGroup(["Due1"]);
  const [other] = await makeGroup(["Zed", "Yan"]);
  await act(a, "answer", { text: "Coffee" });
  process.env.VICINI_DEMO_GROUPS = d.id + ":2"; process.env.VICINI_DUE_GROUPS = due.id;
  const dry = await (await erase({ ids: [a.id, d.id, due.id, "nosuchgrp1", "BAD"] })).json();
  expect(dry.confirm).toBe(false);
  expect(dry.groups.map((x: any) => x.status)).toEqual(["would erase", "kept: store reviewers' demo group", "kept: store reviewers' demo group", "not found"]);
  expect(dry.groups[0]).toMatchObject({ id: a.id, people: 3, type: "friends" });
  expect((await state(a)).members.length).toBe(3); // nothing changed yet
  const real = await (await erase({ ids: [a.id, d.id, due.id], confirm: true })).json();
  expect(real.groups.map((x: any) => x.status)).toEqual(["erased", "kept: store reviewers' demo group", "kept: store reviewers' demo group"]);
  for (const p of [a, b]) expect((await act(p, "state", undefined, "GET")).status).toBe(404); // the same as a group everyone left
  expect((await state(d)).members.length).toBe(2); expect((await state(due)).members.length).toBe(1); expect((await state(other)).members.length).toBe(2);
  expect((await (await erase({ ids: [a.id], confirm: true })).json()).groups[0].status).toBe("not found");
});
