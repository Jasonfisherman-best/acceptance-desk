// Backend access: one client for sign-in and data, created on first use.
// The SDK and the deploy-time config load lazily, so the check itself still
// works when either is missing (page opened from disk, offline, no backend).
const SDK = "https://esm.sh/@aws-amplifygen3/backend-client-js@1.0.0";

let clientPromise;
export function backend() {
  if (!clientPromise) {
    clientPromise = (async () => {
      // No config.js (page opened from the repository, no deploy): no backend.
      const { BACKEND } = await import("./config.js").catch(() => ({ BACKEND: {} }));
      if (!BACKEND.url || !BACKEND.key) throw new Error("not-configured");
      const { createClient } = await import(SDK);
      return createClient(BACKEND.url, BACKEND.key);
    })();
  }
  return clientPromise;
}

// Plain sentences for the errors a user can do something about.
export function explain(error) {
  if (!error) return "";
  const byCode = {
    "not-configured": "This copy of the page has no backend, so sign-in is unavailable. The check still works.",
    INVALID_EMAIL_OR_PASSWORD: "That email and password do not match.",
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "There is already an account for that email. Sign in instead.",
    PASSWORD_TOO_SHORT: "Use a password of at least 8 characters.",
    INVALID_EMAIL: "That does not look like an email address.",
    VALIDATION_ERROR: "Enter an email address and a password.",
    "42501": "You need to be signed in for that.",
    WRITE_CONFLICT: "The backend refused that write.",
  };
  if (error.status === 0) return "Cannot reach the backend. Check your connection and try again.";
  return byCode[error.code] ?? byCode[error.message] ?? "Something went wrong: " + (error.message ?? error.code ?? "unknown error");
}

export async function currentUser() {
  const b = await backend();
  const { data } = await b.auth.getSession();
  return data?.session?.user ?? null;
}

export async function signUp(email, password) {
  const b = await backend();
  return b.auth.signUp.email({ email, password, name: email.split("@")[0] });
}

export async function signIn(email, password) {
  const b = await backend();
  return b.auth.signIn.email({ email, password });
}

export async function signOut() {
  const b = await backend();
  return b.auth.signOut();
}

// Rule sets: the signed-in manager's own rows only (row level security).
export async function listRuleSets() {
  const b = await backend();
  return b.from("rule_sets").select("*").order("created_at", { ascending: false });
}

// Insert a new rule set, or update the one with rs.id. Returns the saved row.
export async function saveRuleSet(rs) {
  const b = await backend();
  const row = {
    name: rs.name, full_refund_days: rs.full_refund_days, last_refund_day: rs.last_refund_day,
    fee_rate: rs.fee_rate, shipping_whole_order_only: rs.shipping_whole_order_only, rounding: rs.rounding,
  };
  const q = rs.id
    ? b.from("rule_sets").update(row).eq("id", rs.id).select().single()
    : b.from("rule_sets").insert(row).select().single();
  return q;
}

// Reports: newest first, with the name of the rule set each one used.
export async function listReports() {
  const b = await backend();
  return b.from("reports")
    .select("id, created_at, verdict, rules_passed, rules_total, total_money_wrong, issues, rule_sets(name)")
    .order("created_at", { ascending: false }).limit(20);
}

export async function saveReport(report) {
  const b = await backend();
  return b.from("reports").insert(report).select().single();
}
