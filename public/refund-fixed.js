// The AI's refund program with its four mistakes corrected, written in the AI
// program's own style with the owner's numbers in it. It stands for "the program
// after the fixes". The self-check runs the desk on it: any issue reported here
// would be a false alarm. The deliberately broken copies in selfcheck.js start from it.
import { goodsTotal, paidTotal, lineValue, runSteps } from "./steps.js";

export const fixedSteps = {
  // Fix 1: the fee starts on day 8; day 7 is still a full refund.
  rate: o => (o.days >= 31 ? 1 : o.days >= 8 ? 0.1 : 0),
  // Fix 2: the coupon is split by price, not by item count.
  shares: o => o.returns.map(r => o.coupon * lineValue(o, r) / goodsTotal(o)),
  // Fix 3: shipping comes back only when the whole order is returned within 30 days.
  shipping: o => {
    const allBack = o.items.every((it, i) =>
      o.returns.filter(r => r.item === i).reduce((s, r) => s + r.qty, 0) === it.qty);
    return allBack && o.days <= 30 ? o.shipping : 0;
  },
  total: (o, rate, shares, ship) => {
    const goods = o.returns.reduce((s, r, i) => s + (lineValue(o, r) - shares[i]) * (1 - rate), 0);
    return Math.max(0, Math.min(goods + ship, paidTotal(o)));
  },
  // Fix 4: round to the cent instead of cutting the fraction off. The tiny allowance
  // keeps an exact half cent rounding up when float noise lands it a hair below (the
  // random-order check found this on 1 order in 500 before it was added).
  round: (o, total) => Math.round(total * 100 + 1e-6) / 100,
};

export const fixedProgramRefund = o => runSteps(o, fixedSteps)[4];
