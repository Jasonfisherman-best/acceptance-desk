// The five refund rules, written the way the rules owner says them,
// and example orders with the amount each one SHOULD refund.
// Expected amounts are the owner's answers, not computed by the desk.
export const RULES = [
  { id: "R1", title: "Return window and fee",
    text: "Day 0 to 7 after delivery: full refund. Day 8 to 30: 10% fee on the goods. Day 31 or later: no refund." },
  { id: "R2", title: "Coupon split",
    text: "An order coupon is shared across items by their price share. A returned item gives back only its own share." },
  { id: "R3", title: "Shipping",
    text: "Shipping is refunded only when the whole order is returned within 30 days. No fee is taken from shipping." },
  { id: "R4", title: "Never more than paid",
    text: "A refund is never more than the customer paid, and never below zero." },
  { id: "R5", title: "Rounding",
    text: "Round to the cent, half up (0.005 becomes 0.01)." },
];

// items: price in dollars. returns: which item and how many come back.
export const EXAMPLES = [
  // R1
  { rule: "R1", id: "EX-101", note: "Day 7, one of two items, no coupon",
    items: [{ name: "T-shirt", price: 39.95, qty: 1 }, { name: "Cap", price: 19.0, qty: 1 }],
    coupon: 0, shipping: 6, days: 7, returns: [{ item: 0, qty: 1 }], expected: 39.95 },
  { rule: "R1", id: "EX-102", note: "Day 8, one of two items, no coupon",
    items: [{ name: "T-shirt", price: 40.0, qty: 1 }, { name: "Cap", price: 20.0, qty: 1 }],
    coupon: 0, shipping: 6, days: 8, returns: [{ item: 0, qty: 1 }], expected: 36.0 },
  { rule: "R1", id: "EX-103", note: "Day 31, too late",
    items: [{ name: "Jacket", price: 120.0, qty: 1 }, { name: "Socks", price: 10.0, qty: 1 }],
    coupon: 0, shipping: 6, days: 31, returns: [{ item: 0, qty: 1 }], expected: 0 },
  // R2
  { rule: "R2", id: "EX-201", note: "Cheap item x3 and dear item x1, return the dear one",
    items: [{ name: "Socks", price: 10.0, qty: 3 }, { name: "Shoes", price: 70.0, qty: 1 }],
    coupon: 20, shipping: 0, days: 2, returns: [{ item: 1, qty: 1 }], expected: 56.0 },
  { rule: "R2", id: "EX-202", note: "Return the cheap items",
    items: [{ name: "Socks", price: 10.0, qty: 3 }, { name: "Shoes", price: 70.0, qty: 1 }],
    coupon: 20, shipping: 0, days: 2, returns: [{ item: 0, qty: 3 }], expected: 24.0 },
  // R3
  { rule: "R3", id: "EX-301", note: "Whole order back on day 20",
    items: [{ name: "Mug", price: 25.0, qty: 2 }],
    coupon: 0, shipping: 8, days: 20, returns: [{ item: 0, qty: 2 }], expected: 53.0 },
  { rule: "R3", id: "EX-302", note: "Part of the order back on day 3",
    items: [{ name: "Mug", price: 25.0, qty: 2 }],
    coupon: 0, shipping: 8, days: 3, returns: [{ item: 0, qty: 1 }], expected: 25.0 },
  { rule: "R3", id: "EX-303", note: "Whole order back on day 3",
    items: [{ name: "Mug", price: 25.0, qty: 2 }],
    coupon: 0, shipping: 8, days: 3, returns: [{ item: 0, qty: 2 }], expected: 58.0 },
  // R4
  { rule: "R4", id: "EX-401", note: "Single item, coupon, no shipping",
    items: [{ name: "Lamp", price: 60.0, qty: 1 }],
    coupon: 10, shipping: 0, days: 1, returns: [{ item: 0, qty: 1 }], expected: 50.0 },
  { rule: "R4", id: "EX-402", note: "Whole order, coupon and shipping",
    items: [{ name: "Lamp", price: 60.0, qty: 1 }],
    coupon: 10, shipping: 5, days: 1, returns: [{ item: 0, qty: 1 }], expected: 55.0 },
  // R5
  { rule: "R5", id: "EX-501", note: "Total lands on a whole cent",
    items: [{ name: "Shirt", price: 39.95, qty: 2 }, { name: "Pants", price: 89.0, qty: 2 }],
    coupon: 0, shipping: 0, days: 5, returns: [{ item: 0, qty: 2 }, { item: 1, qty: 2 }], expected: 257.9 },
  { rule: "R5", id: "EX-502", note: "Half a cent rounds up",
    items: [{ name: "Pen", price: 0.15, qty: 1 }, { name: "Box", price: 9.85, qty: 1 }],
    coupon: 0, shipping: 0, days: 10, returns: [{ item: 0, qty: 1 }], expected: 0.14 },
  // Two rules at once: proves one order can show two separate mistakes.
  { rule: "R2", also: "R5", id: "EX-601", note: "Coupon split and a fraction of a cent in one order",
    items: [{ name: "Socks", price: 10.0, qty: 3 }, { name: "Book", price: 70.05, qty: 1 }],
    coupon: 20, shipping: 0, days: 2, returns: [{ item: 1, qty: 1 }], expected: 56.05 },
];

// The rule texts for a rule set, written the way the owner says them.
// With the default rule set these are exactly the texts in RULES above.
export function ruleTexts(rs) {
  const pct = Math.round(rs.fee_rate * 1000) / 10;
  const feeDays = rs.last_refund_day > rs.full_refund_days
    ? ` Day ${rs.full_refund_days + 1} to ${rs.last_refund_day}: ${pct}% fee on the goods.` : "";
  const rounding = {
    "half-up": "Round to the cent, half up (0.005 becomes 0.01).",
    "half-even": "Round to the cent, half to even (0.005 becomes 0.00, 0.015 becomes 0.02).",
    "down": "Round down to the cent (0.009 becomes 0.00).",
  };
  return {
    R1: `Day 0 to ${rs.full_refund_days} after delivery: full refund.${feeDays} Day ${rs.last_refund_day + 1} or later: no refund.`,
    R2: RULES[1].text,
    R3: rs.shipping_whole_order_only
      ? `Shipping is refunded only when the whole order is returned within ${rs.last_refund_day} days. No fee is taken from shipping.`
      : `Shipping is refunded on any return within ${rs.last_refund_day} days, whole order or not. No fee is taken from shipping.`,
    R4: RULES[3].text,
    R5: rounding[rs.rounding],
  };
}
