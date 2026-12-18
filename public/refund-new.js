// The refund program an AI agent rewrote. It looks right and passes its own
// tests, but it has four mistakes planted in it on purpose.
import { goodsTotal, paidTotal, lineValue, runSteps } from "./steps.js";

export const newSteps = {
  // Mistake 1: the fee starts on day 7, not day 8.
  rate: o => (o.days >= 31 ? 1 : o.days >= 7 ? 0.1 : 0),
  // Mistake 2: the coupon is split by item count, not by price.
  shares: o => {
    const qty = o.items.reduce((s, it) => s + it.qty, 0);
    return o.returns.map(r => o.coupon * (r.qty / qty));
  },
  // Mistake 3: shipping refunded in the first 6 days, whole order or not.
  shipping: o => (o.days <= 6 ? o.shipping : 0),
  total: (o, rate, shares, ship) => {
    const goods = o.returns.reduce((s, r, i) => s + (lineValue(o, r) - shares[i]) * (1 - rate), 0);
    return Math.max(0, Math.min(goods + ship, paidTotal(o)));
  },
  // Mistake 4: cuts off the fraction of a cent instead of rounding.
  round: (o, total) => Math.floor(total * 100) / 100,
};

export const newProgramRefund = o => runSteps(o, newSteps)[4];
export { goodsTotal };
