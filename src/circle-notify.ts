// Vicini: alerts to Nearune's own Slack. Same channels and variables as
// slackPost in server.ts: safety alerts go to #nearune-alert.
export function alertSlack(text: string, tag: string): void {
  console.log("[circle-" + tag + "] " + text);
  const hook = Bun.env.SLACK_ALERTS_WEBHOOK_URL || Bun.env.SLACK_WEBHOOK_URL;
  if (!hook) return;
  fetch(hook, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) })
    .then((r) => { if (!r.ok) console.error("[slack] circle-" + tag + " post failed status=" + r.status); })
    .catch((e) => console.error("[slack] circle-" + tag + " post error", e));
}
/** Names go into Slack as plain text: no @channel, links or formatting. */
export const slackSafe = (s: string) => String(s || "").replace(/[<>&*_~`@]/g, "").slice(0, 60);
