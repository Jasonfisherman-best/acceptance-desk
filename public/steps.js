// The refund is worked out in five steps. Each step belongs to one rule,
// so when a step is wrong we know which rule is broken.
export const STEPS = [
  { n: 1, rule: "R1", name: "Fee rate from the day count" },
  { n: 2, rule: "R2", name: "Coupon share of returned items" },
  { n: 3, rule: "R3", name: "Shipping to refund" },
  { n: 4, rule: "R4", name: "Add up and cap at what was paid" },
  { n: 5, rule: "R5", name: "Round to the cent" },
];

// The numbers a manager can set in the rules. These defaults are the rules
// exactly as the owner wrote them; a saved rule set in the backend has the same fields.
export const DEFAULT_RULE_SET = {
  name: "Store refund rules",
  full_refund_days: 7,          // R1: day 0..7 is a full refund
  last_refund_day: 30,          // R1: after this day nothing is refunded
  fee_rate: 0.1,                // R1: fee on the goods between those days
  shipping_whole_order_only: true, // R3: shipping comes back only with the whole order
  rounding: "half-up",          // R5: half-up, half-even or down
};

export const goodsTotal = o => o.items.reduce((s, it) => s + it.price * it.qty, 0);
export const paidTotal = o => goodsTotal(o) - o.coupon + o.shipping;
export const lineValue = (o, r) => o.items[r.item].price * r.qty;
export const wholeOrder = o => o.items.every((it, i) =>
  o.returns.filter(r => r.item === i).reduce((s, r) => s + r.qty, 0) === it.qty);

// Ways to round a number of cents. A value within a millionth of a cent of a
// whole cent counts as that cent, so float noise never moves a refund.
const ROUND = {
  "half-up": c => Math.floor(c + 0.5 + 1e-6),
  "half-even": c => {
    const f = Math.floor(c + 1e-6);
    const rest = c - f;
    if (Math.abs(rest - 0.5) < 1e-6) return f % 2 === 0 ? f : f + 1;
    return rest > 0.5 ? f + 1 : f;
  },
  "down": c => Math.floor(c + 1e-6),
};

// Standard steps: the rules exactly as the owner wrote them, with the rule set's numbers.
export function makeStandardSteps(rs = DEFAULT_RULE_SET) {
  return {
    rate: o => (o.days <= rs.full_refund_days ? 0 : o.days <= rs.last_refund_day ? rs.fee_rate : 1),
    shares: o => o.returns.map(r => o.coupon * lineValue(o, r) / goodsTotal(o)),
    shipping: o => ((wholeOrder(o) || !rs.shipping_whole_order_only) && o.days <= rs.last_refund_day ? o.shipping : 0),
    total: (o, rate, shares, ship) => {
      const goods = o.returns.reduce((s, r, i) => s + (lineValue(o, r) - shares[i]) * (1 - rate), 0);
      return Math.max(0, Math.min(goods + ship, paidTotal(o)));
    },
    round: (o, total) => ROUND[rs.rounding](total * 100) / 100,
  };
}

// The default rules, kept under the old name so nothing that imports it changes.
export const standardSteps = makeStandardSteps(DEFAULT_RULE_SET);

// Run five steps, any of them possibly swapped, and keep every middle value.
export function runSteps(o, s) {
  const rate = s.rate(o);
  const shares = s.shares(o);
  const ship = s.shipping(o);
  const total = s.total(o, rate, shares, ship);
  const refund = s.round(o, total);
  return [rate, shares, ship, total, refund];
}
