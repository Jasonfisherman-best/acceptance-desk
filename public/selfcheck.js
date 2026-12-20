// Does the desk itself work? Method 5 of the acceptance lab: run the desk on a
// program known to be right (it must report nothing) and on copies of it with one
// mistake put back each (it must catch the mistake and name the right rule).
// Everything here uses the owner's own numbers, because the programs are written
// with those numbers in them, like the AI's program is.
import { runAcceptance } from "./app.js";
import { RULES } from "./rules.js";
import { DEFAULT_RULE_SET, lineValue, paidTotal } from "./steps.js";
import { fixedSteps } from "./refund-fixed.js";
import { newSteps } from "./refund-new.js";

const sumGoods = (o, rate, shares) =>
  o.returns.reduce((s, r, i) => s + (lineValue(o, r) - shares[i]) * (1 - rate), 0);

// Each mutant is the fixed program with exactly one mistake. "expect" says what a
// good desk should do with it: catch it, or, for M4, be unable to tell it apart.
export const MUTANTS = [
  { id: "M1", rule: "R1", mistake: "The fee starts on day 7 instead of day 8 (the AI's first mistake).", expect: "caught",
    steps: { ...fixedSteps, rate: o => (o.days >= 31 ? 1 : o.days >= 7 ? 0.1 : 0) } },
  { id: "M2", rule: "R2", mistake: "The coupon is split by item count instead of by price (the AI's second mistake).", expect: "caught",
    steps: { ...fixedSteps, shares: o => {
      const qty = o.items.reduce((s, it) => s + it.qty, 0);
      return o.returns.map(r => o.coupon * (r.qty / qty));
    } } },
  { id: "M3", rule: "R3", mistake: "Shipping is refunded in the first 6 days, whole order or not (the AI's third mistake).", expect: "caught",
    steps: { ...fixedSteps, shipping: o => (o.days <= 6 ? o.shipping : 0) } },
  { id: "M4", rule: "R4", mistake: "No cap at what was paid.", expect: "equivalent",
    why: "With the other four steps right, a refund never exceeds what was paid, so the cap never changes a number. " +
         "Its absence is invisible to any example until another step is wrong too. A checker that \"caught\" it would be guessing.",
    steps: { ...fixedSteps, total: (o, rate, shares, ship) => sumGoods(o, rate, shares) + ship } },
  { id: "M5", rule: "R4", mistake: "The cap forgets that shipping was paid too, so a whole-order return is capped too low.", expect: "caught",
    steps: { ...fixedSteps, total: (o, rate, shares, ship) =>
      Math.max(0, Math.min(sumGoods(o, rate, shares) + ship, paidTotal(o) - o.shipping)) } },
  { id: "M6", rule: "R5", mistake: "The fraction of a cent is cut off instead of rounded (the AI's fourth mistake).", expect: "caught",
    steps: { ...fixedSteps, round: (o, total) => Math.floor(total * 100) / 100 } },
];

// Run the desk on one program and keep only what the self-check judges.
function judge(program) {
  const r = runAcceptance(DEFAULT_RULE_SET, program);
  return {
    passed: r.rules.filter(x => x.pass).length,
    total: r.rules.length,
    issues: r.issues.map(i => ({ rule: i.rule, step: i.n, money: i.money })),
    ownerMismatch: r.ownerMismatch,
  };
}

export function runSelfCheck() {
  const fixed = judge(fixedSteps);
  const mutants = MUTANTS.map(m => {
    const r = judge(m.steps);
    const caught = r.issues.some(i => i.rule === m.rule);
    const onlyThat = caught && r.issues.every(i => i.rule === m.rule);
    return { ...m, ...r, caught, onlyThat, asExpected: m.expect === "caught" ? onlyThat : !caught };
  });
  const catchable = mutants.filter(m => m.expect === "caught");
  return {
    fixed, falseAlarms: fixed.issues.length,
    mutants, catchable: catchable.length, caught: catchable.filter(m => m.onlyThat).length,
    ai: judge(newSteps),
    allGood: fixed.issues.length === 0 && fixed.ownerMismatch.length === 0 && mutants.every(m => m.asExpected),
  };
}

const money = x => "$" + x.toFixed(2);
const title = id => RULES.find(r => r.id === id).title;
const issueList = r => r.issues.length ? r.issues.map(i => `${i.rule} step ${i.step} (${money(i.money)})`).join(", ") : "none";

export function renderSelfCheck(target) {
  const s = runSelfCheck();
  const verdict = s.allGood
    ? `Caught ${s.caught} of ${s.catchable} planted mistakes, each pointed at the right rule and nothing else. ` +
      `${s.falseAlarms} false alarms on the fixed program.`
    : `The desk did not behave as expected on ${s.mutants.filter(m => !m.asExpected).length} program(s)` +
      `${s.falseAlarms ? ` and raised ${s.falseAlarms} false alarm(s)` : ""}. Do not trust its reports until this is fixed.`;
  target.innerHTML = `
    <p class="verdict ${s.allGood ? "ok" : "bad"}">${verdict}</p>
    <table><thead><tr><th>Program</th><th>Rules passed</th><th>Issues the desk reported</th><th>What a good desk does</th><th>Result</th></tr></thead><tbody>
      <tr class="${s.falseAlarms ? "miss" : ""}"><td><b>Fixed</b><br><small>The AI's program with its four mistakes corrected.</small></td>
        <td>${s.fixed.passed} of ${s.fixed.total}</td><td>${issueList(s.fixed)}</td><td>Reports nothing</td>
        <td><b>${s.falseAlarms ? "FALSE ALARM" : "OK"}</b></td></tr>
      ${s.mutants.map(m => `<tr class="${m.asExpected ? "" : "miss"}">
        <td><b>${m.id}</b> <small>breaks ${m.rule} ${title(m.rule)}</small><br><small>${m.mistake}${m.why ? `<br>${m.why}` : ""}</small></td>
        <td>${m.passed} of ${m.total}</td><td>${issueList(m)}</td>
        <td>${m.expect === "caught" ? `Reports ${m.rule} and only ${m.rule}` : "Cannot tell it from the fixed program"}</td>
        <td><b>${m.expect === "caught" ? (m.onlyThat ? "CAUGHT" : m.caught ? "CAUGHT, BUT BLAMED OTHERS TOO" : "MISSED")
                                        : (m.caught ? "CAUGHT, WHICH SHOULD BE IMPOSSIBLE" : "NOT CAUGHT, AS EXPECTED")}</b></td></tr>`).join("")}
      <tr><td><b>The AI's program</b><br><small>As delivered, for comparison.</small></td>
        <td>${s.ai.passed} of ${s.ai.total}</td><td>${issueList(s.ai)}</td><td>Reports its four mistakes</td><td><b>${s.ai.issues.length} issues</b></td></tr>
    </tbody></table>`;
  return s;
}
