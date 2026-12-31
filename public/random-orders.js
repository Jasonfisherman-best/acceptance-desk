// The check beyond the examples: random orders, with the five-step standard as the judge.
// The example orders are the ones the owner thought of. Random orders reach the days where
// the rules change, partial returns and amounts that do not divide evenly. The standard
// steps are trusted here because the examples already showed they reproduce every refund
// the owner wrote down (tests/desk.test.mjs).
//
// The orders come from a seeded generator: the same seed always makes the same orders,
// so a finding can be shown again. Every order is well formed (a coupon no bigger than
// the goods, returns within the order), because a refund program is not judged on
// orders the shop could never produce.
import { checkOrder, describe, stepTable } from "./app.js";
import { STEPS, DEFAULT_RULE_SET, makeStandardSteps, goodsTotal } from "./steps.js";
import { RULES } from "./rules.js";
import { newSteps } from "./refund-new.js";

// mulberry32, a small well-known seeded generator. Gives numbers in [0, 1).
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NAMES = ["T-shirt", "Cap", "Jeans", "Socks", "Jacket", "Scarf", "Belt", "Hoodie"];
const between = (rnd, lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));   // whole number in lo..hi
const dollars = (rnd, lo, hi) => between(rnd, lo * 100, hi * 100) / 100;     // an amount with cents
const money = x => "$" + x.toFixed(2);

// Days after delivery. Half the orders land on the days where the rules change,
// because that is where day-count mistakes hide.
function randomDays(rnd, rs) {
  const edges = [rs.full_refund_days, rs.full_refund_days + 1, rs.last_refund_day, rs.last_refund_day + 1];
  return rnd() < 0.5 ? edges[between(rnd, 0, 3)] : between(rnd, 0, rs.last_refund_day + 15);
}

// One order in the shape of the examples.
export function randomOrder(rnd, rs = DEFAULT_RULE_SET, n = 1) {
  const first = between(rnd, 0, NAMES.length - 1);
  const items = Array.from({ length: between(rnd, 1, 4) }, (_, i) => ({
    name: NAMES[(first + i) % NAMES.length], price: dollars(rnd, 1, 150), qty: between(rnd, 1, 3),
  }));
  const goods = goodsTotal({ items });
  const coupon = rnd() < 0.4 ? 0 : Math.round(goods * rnd() * 50) / 100;   // 0, or up to half the goods
  const shipping = rnd() < 0.2 ? 0 : dollars(rnd, 3, 20);
  let returns = items.map((it, i) => ({ item: i, qty: between(rnd, 0, it.qty) })).filter(r => r.qty > 0);
  if (rnd() < 0.4) returns = items.map((it, i) => ({ item: i, qty: it.qty }));   // the whole order
  if (!returns.length) returns = [{ item: 0, qty: 1 }];
  return { id: `RND-${n}`, note: "Random order", items, coupon, shipping, days: randomDays(rnd, rs), returns };
}

// Run the desk on n random orders. Like runAcceptance, one finding = the step that is
// wrong on its own; a step that is only off because an earlier step was wrong is not counted.
export function runRandomCheck(ruleSet = DEFAULT_RULE_SET, program = newSteps, n = 500, seed = 1) {
  const rnd = seededRandom(seed);
  const std = makeStandardSteps(ruleSet);
  const orders = Array.from({ length: n }, (_, i) => checkOrder(randomOrder(rnd, ruleSet, i + 1), std, program));
  const steps = STEPS.map(st => {
    const hits = orders.filter(o => o.steps[st.n - 1].own);
    const size = o => Math.abs(o.steps[st.n - 1].impact);
    const worst = hits.reduce((w, o) => (!w || size(o) > size(w) ? o : w), null);
    const money = Math.round(hits.reduce((s, o) => s + size(o) * 100, 0)) / 100;
    return { ...st, title: RULES.find(r => r.id === st.rule).title, hits: hits.length, money, worst };
  });
  const wrong = orders.filter(o => o.diff !== 0).length;
  return { n, seed, ruleSet, orders, steps, wrong, issues: steps.filter(s => s.hits) };
}

export function renderRandomCheck(target, r) {
  const signed = x => (x > 0 ? "+" : x < 0 ? "-" : "") + "$" + Math.abs(x).toFixed(2);
  target.innerHTML = `
    <p class="verdict ${r.wrong ? "bad" : "ok"}">${r.wrong
      ? `${r.wrong} of ${r.n} random refunds are wrong.`
      : `All ${r.n} random refunds match the rules.`}</p>
    <p><small>Seed ${r.seed}, checked against "${r.ruleSet.name}". Every wrong refund is traced to the step
      that is wrong on its own; steps that are only off because of an earlier step are not counted.</small></p>
    <table><thead><tr><th>Rule</th><th>Step</th><th>Orders with this step wrong</th><th>Money wrong</th><th>Worst single order</th></tr></thead><tbody>
      ${r.steps.map(s => `<tr class="${s.hits ? "miss" : ""}">
        <td><b>${s.rule}</b> ${s.title}</td><td>${s.n}. ${s.name}</td>
        <td>${s.hits ? `<b>${s.hits}</b> of ${r.n}` : "none"}</td><td>${s.hits ? money(s.money) : ""}</td>
        <td>${s.worst ? `${s.worst.id}: ${signed(s.worst.steps[s.n - 1].impact)}` : ""}</td></tr>`).join("")}
    </tbody></table>
    ${r.issues.map(s => `<details class="case"><summary><b>Worst order for ${s.rule}:</b> ${s.worst.id},
        this step alone changes the refund by <b>${signed(s.worst.steps[s.n - 1].impact)}</b></summary>
      <p><small>${describe(s.worst)}</small></p>${stepTable(s.worst)}</details>`).join("")}`;
  return r;
}
