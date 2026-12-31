import { RULES, EXAMPLES, ruleTexts } from "./rules.js";
import { STEPS, DEFAULT_RULE_SET, makeStandardSteps, runSteps } from "./steps.js";
import { newSteps } from "./refund-new.js";

const KEYS = ["rate", "shares", "shipping", "total", "round"];
const cents = x => Math.round(x * 100);
const money = x => "$" + x.toFixed(2);
const signed = x => (x > 0 ? "+" : x < 0 ? "-" : "") + "$" + Math.abs(x).toFixed(2);
const same = (a, b) => Array.isArray(a)
  ? a.every((v, i) => Math.abs(v - b[i]) < 1e-9)
  : Math.abs(a - b) < 1e-9;

// Check one order step by step against the standard steps of a rule set.
// "program" is the refund program under test: the AI's by default, or any other
// set of five steps (the self-check passes fixed and deliberately broken ones).
// "alone": the new step gets the correct inputs, so a mismatch is that step's own mistake.
// "whole": the new program runs end to end, so a mismatch may come from an earlier step.
export function checkOrder(o, std = makeStandardSteps(DEFAULT_RULE_SET), program = newSteps) {
  const should = runSteps(o, std);
  const whole = runSteps(o, program);
  const steps = STEPS.map((st, k) => {
    const mixed = runSteps(o, { ...std, [KEYS[k]]: program[KEYS[k]] });
    const own = k === 4 ? cents(mixed[k]) !== cents(should[k]) : !same(mixed[k], should[k]);
    const follows = !own && (k === 4 ? cents(whole[k]) !== cents(should[k]) : !same(whole[k], should[k]));
    return { ...st, should: should[k], got: whole[k], alone: mixed[k], own, follows,
             impact: own ? (cents(mixed[4]) - cents(should[4])) / 100 : 0 };
  });
  const refund = whole[4];
  return { ...o, refund, should: should[4], diff: (cents(refund) - cents(should[4])) / 100, steps };
}

// True when a rule set has the owner's numbers (the name may differ).
export const isDefaultRuleSet = rs =>
  Object.keys(DEFAULT_RULE_SET).every(k => k === "name" || rs[k] === DEFAULT_RULE_SET[k]);

export function runAcceptance(ruleSet = DEFAULT_RULE_SET, program = newSteps) {
  const std = makeStandardSteps(ruleSet);
  const texts = ruleTexts(ruleSet);
  const orders = EXAMPLES.map(o => checkOrder(o, std, program));
  const rules = RULES.map(rule => {
    const checks = orders.filter(e => e.rule === rule.id || e.also === rule.id);
    return { ...rule, text: texts[rule.id], checks, pass: checks.every(c => c.diff === 0) };
  });
  // One issue = one rule + the step that is wrong on its own. Knock-on steps are not issues.
  const issues = STEPS.map(st => {
    const hits = orders.filter(o => o.steps[st.n - 1].own)
      .map(o => ({ order: o, impact: o.steps[st.n - 1].impact }));
    const over = hits.filter(h => h.impact > 0).reduce((s, h) => s + h.impact, 0);
    const under = hits.filter(h => h.impact < 0).reduce((s, h) => s - h.impact, 0);
    return { ...st, title: RULES.find(r => r.id === st.rule).title, hits, over, under,
             money: Math.round((over + under) * 100) / 100 };
  }).filter(i => i.hits.length).sort((a, b) => b.money - a.money);
  // With the owner's numbers the owner also wrote each refund down (EXAMPLES.expected):
  // the standard steps must agree with those answers, or the desk itself is wrong.
  const ownerMismatch = isDefaultRuleSet(ruleSet)
    ? orders.filter(o => cents(o.should) !== cents(o.expected)).map(o => o.id) : [];
  return { orders, rules, issues, ruleSet, ownerMismatch };
}

// Step 1 is a fee rate, step 2 a list of coupon shares, step 4 is before rounding (shown to 4 places).
function showStep(st, v) {
  if (st.n === 1) return Math.round(v * 100) + "% fee";
  if (st.n === 2) return v.map(money).join(" + ") || "none";
  if (st.n === 4) return "$" + v.toFixed(4);
  return money(v);
}

export function describe(e) {
  const items = e.items.map(i => `${i.name} ${money(i.price)} x${i.qty}`).join(", ");
  const back = e.returns.map(r => `${e.items[r.item].name} x${r.qty}`).join(", ");
  return `${items}. Coupon ${money(e.coupon)}, shipping ${money(e.shipping)}. Returned ${back} on day ${e.days}.`;
}

export function stepTable(o) {
  return `<table class="steps"><thead><tr><th>Step</th><th>Should be</th><th>New step, given correct inputs</th><th>New program, whole run</th><th>Finding</th></tr></thead><tbody>
    ${o.steps.map(s => `<tr class="${s.own ? "miss" : s.follows ? "knock" : ""}">
      <td>${s.n}. ${s.name} <small>(${s.rule})</small></td>
      <td>${showStep(s, s.should)}</td><td>${showStep(s, s.alone)}</td><td>${showStep(s, s.got)}</td>
      <td>${s.own ? "<b>Wrong here</b>" : s.follows ? "Off only because an earlier step was wrong" : "OK"}</td></tr>`).join("")}
    </tbody></table>`;
}

export function render({ rules, issues, ruleSet, ownerMismatch }) {
  const passed = rules.filter(r => r.pass).length;
  document.getElementById("result").innerHTML = `
    <p class="verdict ${passed === rules.length ? "ok" : "bad"}">
      ${passed} of ${rules.length} rules pass.
      ${passed === rules.length ? "Ready for the next check." : "Not ready to go live."}</p>
    <p><small>Checked against "${ruleSet.name}"${isDefaultRuleSet(ruleSet) ? ", the owner's own numbers" : ", with edited numbers"}.</small></p>
    ${ownerMismatch.length ? `<p class="verdict bad">The desk's own standard disagrees with the owner's written answers for ${ownerMismatch.join(", ")}. Do not trust this run.</p>` : ""}

    <h2>Issues to fix, biggest money first</h2>
    <p><small>Money counts every wrong cent, whether the customer got too much or too little.
      Orders affected here are example orders only; real counts come from replaying past refunds.</small></p>
    ${issues.length ? `<ol class="issues">${issues.map(i => `
      <li><details><summary><b>${i.rule} ${i.title}:</b> step ${i.n}, "${i.name}", is wrong.
        <span class="facts">${money(i.money)} wrong.
        ${i.under ? `<span class="under">${money(i.under)} too little</span>` : ""}
        ${i.over ? `${money(i.over)} too much` : ""}
        · ${i.hits.length} example order${i.hits.length > 1 ? "s" : ""}</span></summary>
        ${i.hits.map(h => `<div class="case"><b>${h.order.id}</b> <small>${h.order.note}. ${describe(h.order)}</small>
          <p>This mistake alone changes the refund by <b>${signed(h.impact)}</b>.</p>${stepTable(h.order)}</div>`).join("")}
      </details></li>`).join("")}</ol>` : "<p>No issues found.</p>"}

    <h2>Rule by rule</h2>
    ${rules.map(r => `
      <section class="rule ${r.pass ? "ok" : "bad"}">
        <h3><span class="tag">${r.pass ? "PASS" : "FAIL"}</span> ${r.id} ${r.title}</h3>
        <table><thead><tr><th>Order</th><th>Should refund</th><th>New program</th><th>Difference</th></tr></thead><tbody>
        ${r.checks.map(c => `<tr class="${c.diff === 0 ? "" : "miss"}">
          <td><b>${c.id}</b><br><small>${c.note}. ${describe(c)}</small></td>
          <td>${money(c.should)}</td><td>${money(c.refund)}</td>
          <td>${c.diff === 0 ? "matches" : signed(c.diff)}</td></tr>`).join("")}
        </tbody></table>
      </section>`).join("")}`;
}
