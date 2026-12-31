// Tests of the desk's own logic. Run with: node --test tests/desk.test.mjs
// Node's built-in test runner, no packages. Everything runs on the example orders.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runAcceptance } from "../public/app.js";
import { runSelfCheck } from "../public/selfcheck.js";
import { fixedSteps } from "../public/refund-fixed.js";
import { EXAMPLES } from "../public/rules.js";
import { DEFAULT_RULE_SET, makeStandardSteps, runSteps } from "../public/steps.js";

test("the standard steps reproduce every refund the owner wrote down", () => {
  const std = makeStandardSteps(DEFAULT_RULE_SET);
  for (const o of EXAMPLES) assert.equal(runSteps(o, std)[4], o.expected, o.id);
});

test("the AI's program fails exactly the four known rules, with the known money at stake", () => {
  const r = runAcceptance();
  assert.deepEqual(r.rules.map(x => [x.id, x.pass]),
    [["R1", false], ["R2", false], ["R3", false], ["R4", true], ["R5", false]]);
  assert.deepEqual(r.issues.map(i => [i.rule, i.n, i.money]),
    [["R2", 2, 27], ["R3", 3, 16], ["R1", 1, 3.99], ["R5", 5, 0.03]]);
  assert.deepEqual(r.ownerMismatch, []);
});

test("the fixed program passes all five rules with no issues: no false alarms", () => {
  const r = runAcceptance(DEFAULT_RULE_SET, fixedSteps);
  assert.ok(r.rules.every(x => x.pass));
  assert.deepEqual(r.issues, []);
});

test("every catchable mutant is caught and blamed on its own rule only", () => {
  const s = runSelfCheck();
  for (const m of s.mutants.filter(m => m.expect === "caught")) {
    assert.ok(m.onlyThat, `${m.id} (${m.rule}): desk reported ${JSON.stringify(m.issues)}`);
  }
  assert.equal(s.caught, s.catchable);
  assert.equal(s.falseAlarms, 0);
  assert.ok(s.allGood);
});

test("the no-cap mutant M4 cannot be told from the fixed program by the examples", () => {
  const m = runSelfCheck().mutants.find(x => x.id === "M4");
  assert.equal(m.expect, "equivalent");
  assert.equal(m.caught, false);
});

test("an edited rule set changes the standard: with a 15% fee and rounding down, R4 is the only rule left standing", () => {
  const r = runAcceptance({ ...DEFAULT_RULE_SET, fee_rate: 0.15, rounding: "down" });
  assert.deepEqual(r.rules.map(x => x.pass), [false, false, false, true, false]);
  assert.deepEqual(r.ownerMismatch, [], "the owner's answers are not compared against edited rules");
});

// ---- random orders (public/random-orders.js) ----
import { runRandomCheck, randomOrder, seededRandom } from "../public/random-orders.js";
import { MUTANTS } from "../public/selfcheck.js";
import { newSteps } from "../public/refund-new.js";
import { goodsTotal, standardSteps } from "../public/steps.js";

const byRule = r => Object.fromEntries(r.steps.map(s => [s.rule, s.hits]));

test("random orders are well formed: a coupon within the goods, returns within the order", () => {
  const rnd = seededRandom(3);
  for (let i = 0; i < 2000; i++) {
    const o = randomOrder(rnd, DEFAULT_RULE_SET, i);
    assert.ok(o.items.length >= 1 && o.items.length <= 4);
    assert.ok(o.items.every(it => it.price >= 1 && Number.isInteger(it.qty) && it.qty >= 1));
    assert.ok(o.coupon >= 0 && o.coupon <= goodsTotal(o), `coupon ${o.coupon} vs goods ${goodsTotal(o)}`);
    assert.ok(o.shipping >= 0 && Number.isInteger(o.days) && o.days >= 0);
    assert.ok(o.returns.length >= 1 && o.returns.every(r => r.qty >= 1 && r.qty <= o.items[r.item].qty));
    assert.equal(new Set(o.returns.map(r => r.item)).size, o.returns.length, "one return line per item");
  }
});

test("the same seed gives the same orders and findings; another seed gives other orders", () => {
  const a = runRandomCheck(DEFAULT_RULE_SET, newSteps, 200, 7);
  const b = runRandomCheck(DEFAULT_RULE_SET, newSteps, 200, 7);
  const c = runRandomCheck(DEFAULT_RULE_SET, newSteps, 200, 8);
  assert.deepEqual(a.orders, b.orders);
  assert.notDeepEqual(a.orders.map(o => o.items), c.orders.map(o => o.items));
});

test("the fixed program matches the rules on 2000 random orders: no false alarms beyond the examples", () => {
  const r = runRandomCheck(DEFAULT_RULE_SET, fixedSteps, 2000, 1);
  assert.equal(r.wrong, 0);
  assert.deepEqual(byRule(r), { R1: 0, R2: 0, R3: 0, R4: 0, R5: 0 });
});

test("an exact half cent rounds up even when float noise lands it a hair below (found by the random check)", () => {
  // $1.15 returned on day 15: 90% of 115 cents is 103.5 cents, which floats as 103.49999999999999.
  const o = { items: [{ name: "Socks", price: 1.15, qty: 1 }], coupon: 0, shipping: 0, days: 15, returns: [{ item: 0, qty: 1 }] };
  assert.equal(runSteps(o, standardSteps)[4], 1.04);
  assert.equal(runSteps(o, fixedSteps)[4], 1.04);
  assert.equal(Math.round(runSteps(o, standardSteps)[3] * 100) / 100, 1.03, "plain Math.round gets this wrong");
});

test("on random orders the AI's program fails R1, R2, R3 and R5 and never R4", () => {
  const r = runRandomCheck(DEFAULT_RULE_SET, newSteps, 500, 1);
  const hits = byRule(r);
  assert.ok(hits.R1 > 0 && hits.R2 > 0 && hits.R3 > 0 && hits.R5 > 0, JSON.stringify(hits));
  assert.equal(hits.R4, 0);
  assert.ok(r.wrong > 0 && r.wrong <= r.n);
  for (const s of r.issues) assert.ok(s.worst && Math.abs(s.worst.steps[s.n - 1].impact) > 0, `${s.rule} has a worst order`);
});

test("on random orders every catchable mutant is blamed on its own rule only, and M4 still cannot be told apart", () => {
  for (const m of MUTANTS) {
    const hits = byRule(runRandomCheck(DEFAULT_RULE_SET, m.steps, 500, 1));
    const blamed = Object.keys(hits).filter(k => hits[k] > 0);
    if (m.expect === "caught") assert.deepEqual(blamed, [m.rule], `${m.id}: ${JSON.stringify(hits)}`);
    else assert.deepEqual(blamed, [], `${m.id} is an equivalent mutant: ${JSON.stringify(hits)}`);
  }
});
