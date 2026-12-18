// "New program": the refund calculator as rewritten by an AI agent.
// It is deliberately left with the 4 mistakes the desk should catch.
// The desk never edits this file; it only runs it and compares results.
export function newProgramRefund(order) {
  const goodsTotal = order.items.reduce((s, it) => s + it.price * it.qty, 0);
  const totalQty = order.items.reduce((s, it) => s + it.qty, 0);
  let refund = 0;
  for (const r of order.returns) {
    const it = order.items[r.item];
    const amount = it.price * r.qty;
    const couponShare = order.coupon * (r.qty / totalQty); // split by quantity
    let part = amount - couponShare;
    if (order.days >= 31) part = 0;
    else if (order.days >= 7) part = part * 0.9;          // fee starts on day 7
    refund += part;
  }
  if (order.days <= 6) refund += order.shipping;           // shipping on any early return
  const paid = goodsTotal - order.coupon + order.shipping;
  refund = Math.max(0, Math.min(refund, paid));
  return Math.floor(refund * 100) / 100;                   // cuts off instead of rounding
}
