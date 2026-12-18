import { RULES, EXAMPLES } from "./rules.js";
import { newProgramRefund } from "./refund-new.js";

const cents = x => Math.round(x * 100);
const money = x => "$" + x.toFixed(2);

function runAcceptance() {
  return RULES.map(rule => {
    const checks = EXAMPLES.filter(e => e.rule === rule.id).map(e => {
      const actual = newProgramRefund(e);
      const diff = (cents(actual) - cents(e.expected)) / 100;
      return { ...e, actual, diff, pass: diff === 0 };
    });
    return { ...rule, checks, pass: checks.every(c => c.pass) };
  });
}

function describe(e) {
  const items = e.items.map(i => `${i.name} ${money(i.price)} x${i.qty}`).join(", ");
  const back = e.returns.map(r => `${e.items[r.item].name} x${r.qty}`).join(", ");
  return `${items}. Coupon ${money(e.coupon)}, shipping ${money(e.shipping)}. Returned ${back} on day ${e.days}.`;
}

function render(results) {
  const passed = results.filter(r => r.pass).length;
  const out = document.getElementById("result");
  out.innerHTML = `
    <p class="verdict ${passed === results.length ? "ok" : "bad"}">
      ${passed} of ${results.length} rules pass.
      ${passed === results.length ? "Ready for the next check." : "Not ready to go live."}
    </p>
    ${results.map(r => `
      <section class="rule ${r.pass ? "ok" : "bad"}">
        <h3><span class="tag">${r.pass ? "PASS" : "FAIL"}</span> ${r.id} ${r.title}</h3>
        <table>
          <thead><tr><th>Order</th><th>Should refund</th><th>New program</th><th>Difference</th></tr></thead>
          <tbody>
          ${r.checks.map(c => `
            <tr class="${c.pass ? "" : "miss"}">
              <td><b>${c.id}</b><br><small>${c.note}. ${describe(c)}</small></td>
              <td>${money(c.expected)}</td>
              <td>${money(c.actual)}</td>
              <td>${c.pass ? "matches" : (c.diff > 0 ? "+" : "") + c.diff.toFixed(2)}</td>
            </tr>`).join("")}
          </tbody>
        </table>
      </section>`).join("")}
  `;
}

document.getElementById("rules").innerHTML = RULES
  .map(r => `<li><b>${r.id} ${r.title}.</b> ${r.text}</li>`).join("");
document.getElementById("run").addEventListener("click", () => render(runAcceptance()));
