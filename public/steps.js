// The refund is worked out in five steps. Each step belongs to one rule,
// so when a step is wrong we know which rule is broken.
export const STEPS = [
  { n: 1, rule: "R1", name: "Fee rate from the day count" },
  { n: 2, rule: "R2", name: "Coupon share of returned items" },
  { n: 3, rule: "R3", name: "Shipping to refund" },
  { n: 4, rule: "R4", name: "Add up and cap at what was paid" },
  { n: 5, rule: "R5", name: "Round to the cent" },
];

export const goodsTotal = o => o.items.reduce((s, it) => s + it.price * it.qty, 0);
export const paidTotal = o => goodsTotal(o) - o.coupon + o.shipping;
export const lineValue = (o, r) => o.items[r.item].price * r.qty;
export const wholeOrder = o => o.items.every((it, i) =>
  o.returns.filter(r => r.item === i).reduce((s, r) => s + r.qty, 0) === it.qty);

// Standard steps: the rules exactly as the owner wrote them.
export const standardSteps = {
  rate: o => (o.days <= 7 ? 0 : o.days <= 30 ? 0.1 : 1),
  shares: o => o.returns.map(r => o.coupon * lineValue(o, r) / goodsTotal(o)),
  shipping: o => (wholeOrder(o) && o.days <= 30 ? o.shipping : 0),
  total: (o, rate, shares, ship) => {
    const goods = o.returns.reduce((s, r, i) => s + (lineValue(o, r) - shares[i]) * (1 - rate), 0);
    return Math.max(0, Math.min(goods + ship, paidTotal(o)));
  },
  round: (o, total) => Math.floor(total * 100 + 0.5 + 1e-6) / 100,
};

// Run five steps, any of them possibly swapped, and keep every middle value.
export function runSteps(o, s) {
  const rate = s.rate(o);
  const shares = s.shares(o);
  const ship = s.shipping(o);
  const total = s.total(o, rate, shares, ship);
  const refund = s.round(o, total);
  return [rate, shares, ship, total, refund];
}
