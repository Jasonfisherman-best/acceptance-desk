// Keeps the preview backend awake. On the Basic (free) plan, Amplify Gen 3 pauses a
// backend once none of its branches has been used for 7 days; a paused backend keeps
// its data but refuses sign-in until someone runs `aws amplifygen3 backend resume`.
// This script reaches the database once, the way a visitor's browser would:
//   1. read the live page's config.js for the backend address and publishable key,
//   2. GET /health (the backend wakes from its 5-minute nap in a few seconds),
//   3. one anonymous read of rule_sets, which the database itself must refuse (42501).
// No secrets: the publishable key is already public in config.js.
// Run by .github/workflows/keep-awake.yml every day; also fine by hand: node scripts/keep-awake.mjs
const SITE = process.env.SITE_URL ?? "https://preview-ub7h--acceptance-desk.amplify.app";
const TIMEOUT = 90_000;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fail = msg => { console.error("FAIL: " + msg); process.exit(1); };

const cfg = await fetch(`${SITE}/config.js`, { signal: AbortSignal.timeout(TIMEOUT) });
if (!cfg.ok) fail(`${SITE}/config.js answered ${cfg.status}`);
const m = (await cfg.text()).match(/export const BACKEND = (\{.*\});/);
const { url, key } = m ? JSON.parse(m[1]) : {};
if (!url || !key) fail("config.js names no backend");
if (process.env.GITHUB_ACTIONS) console.log(`::add-mask::${key}`);

let health = 0;
for (let attempt = 1; attempt <= 6 && health !== 200; attempt++) {
  if (attempt > 1) await sleep(10_000);
  try { health = (await fetch(`${url}/health`, { signal: AbortSignal.timeout(TIMEOUT) })).status; } catch { health = 0; }
}
if (health !== 200) fail(`${url}/health answered ${health} after 6 attempts`);

const read = await fetch(`${url}/rest/rule_sets?select=id&limit=1`, { headers: { apikey: key }, signal: AbortSignal.timeout(TIMEOUT) });
const body = await read.json().catch(() => ({}));
if (read.status !== 401 || body.code !== "42501") fail(`anonymous read answered ${read.status} ${body.code ?? ""}; expected 401 with code 42501`);

console.log(`OK ${new Date().toISOString()}: ${url} health 200; anonymous read refused by the database (42501).`);
