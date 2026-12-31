// The desk page: sign-in, the rule editor, the check, and saved reports.
// The check logic lives in app.js; this file only wires the page to it and to the backend.
import { runAcceptance, render } from "./app.js";
import { renderSelfCheck } from "./selfcheck.js";
import { runRandomCheck, renderRandomCheck } from "./random-orders.js";
import { newSteps } from "./refund-new.js";
import { RULES, ruleTexts } from "./rules.js";
import { DEFAULT_RULE_SET } from "./steps.js";
import * as api from "./backend.js";

const $ = id => document.getElementById(id);
const money = x => "$" + Number(x).toFixed(2);
const FIELDS = ["full_refund_days", "last_refund_day", "fee_rate", "shipping_whole_order_only", "rounding"];

let user = null;         // the signed-in user, or null
let saved = [];          // the manager's saved rule sets
let loaded = null;       // the saved rule set the editor was filled from, or null
let lastResult = null;   // the last acceptance result, for "Save this report"

function say(id, text, bad = false) {
  $(id).textContent = text;
  $(id).classList.toggle("bad", bad);
}

// ---- rule editor ----
function readRuleSet() {
  return {
    name: $("rs-name").value.trim() || DEFAULT_RULE_SET.name,
    full_refund_days: Number($("rs-full").value),
    last_refund_day: Number($("rs-last").value),
    fee_rate: Math.round(Number($("rs-fee").value) * 10) / 1000,
    shipping_whole_order_only: $("rs-ship").checked,
    rounding: $("rs-round").value,
  };
}

function fillEditor(rs, from = null) {
  loaded = from;
  $("rs-name").value = rs.name;
  $("rs-full").value = rs.full_refund_days;
  $("rs-last").value = rs.last_refund_day;
  $("rs-fee").value = Math.round(rs.fee_rate * 1000) / 10;
  $("rs-ship").checked = rs.shipping_whole_order_only;
  $("rs-round").value = rs.rounding;
  onEdit();
}

function problemWith(rs) {
  if (!(rs.full_refund_days >= 0 && Number.isInteger(rs.full_refund_days))) return "Full-refund days must be a whole number, 0 or more.";
  if (!(Number.isInteger(rs.last_refund_day) && rs.last_refund_day >= rs.full_refund_days)) return "The last refundable day must not be before the last full-refund day.";
  if (!(rs.fee_rate >= 0 && rs.fee_rate <= 1)) return "The fee must be between 0% and 100%.";
  return "";
}

// The editor matches the loaded saved rule set only while nothing was changed.
const unchanged = rs => loaded && FIELDS.every(f => rs[f] === loaded[f]) && rs.name === loaded.name;

function onEdit() {
  const rs = readRuleSet();
  const problem = problemWith(rs);
  say("ruleset-msg", problem, true);
  const texts = problem ? null : ruleTexts(rs);
  $("rules").innerHTML = RULES.map(r => `<li><b>${r.id} ${r.title}.</b> ${texts ? texts[r.id] : r.text}</li>`).join("");
  $("rs-state").textContent = !loaded ? "Not saved yet." : unchanged(rs) ? `Saved as "${loaded.name}".` : `Edited since "${loaded.name}" was saved.`;
  $("rs-save").textContent = loaded ? "Save changes" : "Save rule set";
  // A result belongs to the rules it ran with, so an edit clears it.
  $("result").innerHTML = "";
  $("random").innerHTML = "";
  $("report-actions").hidden = true;
  lastResult = null;
}

function fillSavedList(selectId = "") {
  $("rs-saved").innerHTML = `<option value="">Owner's defaults</option>` +
    saved.map(r => `<option value="${r.id}">${r.name}</option>`).join("");
  $("rs-saved").value = selectId;
}

async function loadRuleSets(selectId = "") {
  const { data, error } = await api.listRuleSets();
  if (error) return say("ruleset-msg", api.explain(error), true);
  saved = data;
  fillSavedList(selectId);
}

$("rs-saved").addEventListener("change", () => {
  const r = saved.find(x => String(x.id) === $("rs-saved").value);
  fillEditor(r ?? DEFAULT_RULE_SET, r ?? null);
});
$("rs-reset").addEventListener("click", () => { fillSavedList(""); fillEditor(DEFAULT_RULE_SET); });
for (const id of ["rs-name", "rs-full", "rs-last", "rs-fee", "rs-ship", "rs-round"]) $(id).addEventListener("input", onEdit);

$("rs-save").addEventListener("click", async () => {
  const rs = readRuleSet();
  const problem = problemWith(rs);
  if (problem) return say("ruleset-msg", problem, true);
  const { data, error } = await api.saveRuleSet(loaded ? { ...rs, id: loaded.id } : rs);
  if (error) return say("ruleset-msg", api.explain(error), true);
  await loadRuleSets(String(data.id));
  fillEditor(data, data);
  say("ruleset-msg", `Saved "${data.name}".`);
});

// ---- the check ----
$("run").addEventListener("click", () => {
  const rs = readRuleSet();
  if (problemWith(rs)) return;
  lastResult = runAcceptance(rs);
  render(lastResult);
  $("report-actions").hidden = false;
  $("save-report").disabled = !user;
  say("report-msg", user ? "" : "Sign in to keep this report.");
});

// ---- random orders ----
$("rnd-run").addEventListener("click", () => {
  const rs = readRuleSet();
  if (problemWith(rs)) return;
  const seed = Math.min(999999, Math.max(0, Math.floor(Number($("rnd-seed").value) || 0)));
  $("rnd-seed").value = seed;
  renderRandomCheck($("random"), runRandomCheck(rs, newSteps, 500, seed));
});

$("save-report").addEventListener("click", async () => {
  const r = lastResult;
  if (!r) return;
  const rs = readRuleSet();
  const passed = r.rules.filter(x => x.pass).length;
  const report = {
    rule_set_id: loaded && unchanged(rs) ? loaded.id : null,
    verdict: passed === r.rules.length ? "pass" : "fail",
    rules_passed: passed,
    rules_total: r.rules.length,
    issues: r.issues.map(i => ({ rule: i.rule, step: i.n, name: i.name, money: i.money,
                                 over: i.over, under: i.under, orders: i.hits.map(h => h.order.id) })),
    total_money_wrong: Math.round(r.issues.reduce((s, i) => s + i.money, 0) * 100) / 100,
  };
  const { error } = await api.saveReport(report);
  if (error) return say("report-msg", api.explain(error), true);
  say("report-msg", report.rule_set_id ? "Report saved." : "Report saved. It used unsaved rules, so it is not linked to a rule set.");
  await loadReports();
});

// ---- saved reports ----
async function loadReports() {
  const { data, error } = await api.listReports();
  if (error) { $("history").innerHTML = `<p class="bad">${api.explain(error)}</p>`; return; }
  $("history").innerHTML = data.length ? `<table><thead><tr><th>When</th><th>Verdict</th><th>Rules</th><th>Money wrong</th><th>Rule set</th></tr></thead><tbody>
    ${data.map(r => `<tr class="${r.verdict === "pass" ? "" : "miss"}">
      <td>${new Date(r.created_at).toLocaleString()}</td>
      <td><b>${r.verdict.toUpperCase()}</b></td>
      <td>${r.rules_passed} of ${r.rules_total}</td>
      <td>${money(r.total_money_wrong)}</td>
      <td>${r.rule_sets?.name ?? "<small>unsaved rules</small>"}${r.issues.length ? `<br><small>${r.issues.map(i => `${i.rule} step ${i.step}: ${money(i.money)}`).join("; ")}</small>` : ""}</td>
    </tr>`).join("")}</tbody></table>` : "<p><small>No reports saved yet.</small></p>";
}

// ---- account ----
async function refreshUser() {
  try {
    user = await api.currentUser();
  } catch (e) {
    user = null;
    $("signin-form").hidden = true;
    $("whoami").hidden = true;
    say("account-msg", api.explain(e));
    return;
  }
  $("signin-form").hidden = !!user;
  $("whoami").hidden = !user;
  $("signed-in").hidden = !user;
  $("signed-out").hidden = !!user;
  if (user) {
    $("whoami-email").textContent = user.email ?? user.name ?? "signed in";
    await loadRuleSets("");
    await loadReports();
  } else {
    saved = [];
    fillSavedList("");
    // Drop a saved rule set from the editor on sign-out. Otherwise leave the editor
    // and its results alone: while the backend wakes up this runs seconds after the
    // page opened, and must not wipe a check the manager already ran.
    if (loaded) fillEditor(DEFAULT_RULE_SET);
    $("history").innerHTML = "<p><small>Sign in to see your saved reports.</small></p>";
  }
}

async function account(action) {
  const email = $("email").value.trim();
  const password = $("password").value;
  if (!email || !password) return say("account-msg", "Enter an email address and a password.", true);
  say("account-msg", "One moment…");
  const { error } = await action(email, password);
  if (error) return say("account-msg", api.explain(error), true);
  $("password").value = "";
  say("account-msg", "");
  await refreshUser();
}

$("signin-form").addEventListener("submit", e => { e.preventDefault(); account(api.signIn); });
$("signup").addEventListener("click", () => account(api.signUp));
$("signout").addEventListener("click", async () => {
  await api.signOut();
  say("account-msg", "Signed out.");
  await refreshUser();
});

// ---- start ----
fillEditor(DEFAULT_RULE_SET);
renderSelfCheck($("selfcheck"));
refreshUser();
