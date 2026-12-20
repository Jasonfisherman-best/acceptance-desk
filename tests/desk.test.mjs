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
