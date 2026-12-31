# AI Delivery Acceptance Desk

A one-page desk where a business owner checks work delivered by an AI coding
agent against their own rules before it ships. The demo checks an AI-written
refund calculator against five refund rules (return window and fee, coupon
split, shipping, never-more-than-paid, rounding) on example orders, breaks each
refund into five steps, and lists what is wrong sorted by the money at stake.

The owner can change the rule parameters (full-refund days, last refundable
day, fee rate, shipping rule, rounding); the check recomputes the expected
refunds from those numbers. A signed-in manager keeps named rule sets and the
reports of past checks.

Built for the AWS **"Amplify Your Ideas"** competition and hosted on
AWS Amplify Gen 3.

Live preview: https://preview-ub7h--acceptance-desk.amplify.app

## What is in this repository

| Path | Purpose |
| --- | --- |
| `public/index.html` | The page: sign-in bar, rule editor, the check, saved reports. |
| `public/desk.js` | Wires the page to the check and to the backend. |
| `public/app.js` | The check runner: runs the AI code against the five-step standard. |
| `public/rules.js` | The five refund rules (text generated from the parameters) and example orders with the owner's expected refunds. |
| `public/steps.js` | The refund worked out in five steps from a rule set, one step per rule. |
| `public/refund-new.js` | The AI-written refund code under test. |
| `public/random-orders.js` | The check beyond the examples: 500 random orders from a seed, judged by the five-step standard. |
| `public/refund-fixed.js`, `public/selfcheck.js` | The desk's self-check: the fixed program (must pass) and six copies with one mistake each (must be caught). |
| `tests/desk.test.mjs`, `.github/workflows/test.yml` | The desk's own tests, run with Node's built-in runner on every push. |
| `public/backend.js` | Sign-in and data access through the Amplify backend client SDK. |
| `scripts/write-config.mjs` | Build step: writes `public/config.js` (backend address and publishable key). Not committed. |
| `scripts/serve.mjs` | Dependency-free static server for local runs. |
| `scripts/keep-awake.mjs`, `.github/workflows/keep-awake.yml` | Daily job that reaches the backend so the free plan does not pause it. |
| `migrations/*.sql` | Database schema as numbered SQL migrations: tables, grants, row level security. |
| `amplify.jsonc` | Amplify Gen 3 app configuration: deploy block and sign-in settings. |
| `proof/` | Command outputs kept as competition proof (skill install, plugin install, backend deploy, tests). |
| `CLAUDE.md` | Rules for the AI coding agent (AWS Agent Toolkit starter rules). |
| `LICENSE` | MIT. |

## Backend

The app has an Amplify Gen 3 backend: a managed Postgres database with
email + password sign-in and a Data API, created from the `backend` block in
`amplify.jsonc`. Two tables, both private to the signed-in manager who owns
the row:

- `rule_sets`: the refund rule parameters a manager checks against
  (full-refund days, last refundable day, fee rate, shipping rule, rounding).
- `reports`: one acceptance run: verdict, rules passed, issue list, money at stake.

Each table's grant and row level security policies live in the same migration
as the table, so "only my own rows" is enforced by the database. Anonymous
callers are refused (`42501`).

How the page reaches it:

- Every deployment sets `AMPLIFY_BACKEND_URL` and
  `AMPLIFY_BACKEND_PUBLISHABLE_KEY` for the build. The build command
  (`node scripts/write-config.mjs`) writes them to `public/config.js`, which
  is ignored by git. The key is the publishable one: it only grants the
  anonymous role, and row level security protects the data.
- The browser loads `@aws-amplifygen3/backend-client-js` from esm.sh and
  signs in with the page's own form. Nothing is installed with npm.
- Without a `config.js` (page opened from the repository, no deploy) the
  check still works; sign-in just says it is unavailable.

## Beyond the example orders

The example orders are the ones the owner thought of. The page can also make
500 random orders from a seed (`public/random-orders.js`), work out each
refund with the five-step standard, and compare: how many orders each step
gets wrong, the money at stake, and the worst single order shown step by step.
Half the orders land on the days where the rules change; the rest return part
of an order or carry a coupon that does not split evenly. Every order is one
the shop could produce (a coupon within the goods, returns within the order),
and the same seed always gives the same orders, so a finding can be shown
again. The standard is trusted as the judge because the first test shows it
reproduces every refund the owner wrote down.

This check paid for itself at once. The fixed program, clean on all 13
examples, got 1 random order in 500 wrong by one cent: its exact refund was a
half cent, floating-point noise put it a hair below, and plain rounding went
down where the rule says up. The fixed program now allows for that noise and
a test keeps the case ($1.15 returned on day 15). Random orders do not expose
the no-cap mutant M4 either: with the other steps right, no valid order makes
the cap act.

## Does the desk itself work?

A checker is only worth trusting if it is tested too, so the page ends with a
self-check that runs the desk on known programs with the owner's own numbers:

- the AI's program with its four mistakes corrected (`public/refund-fixed.js`)
  must pass all five rules with no issues: zero false alarms;
- six copies of that fixed program with one mistake put back each
  (`public/selfcheck.js`, M1 to M6) must each be caught and blamed on their own
  rule only. M4, "no cap at what was paid", is the exception the page explains:
  with the other steps right a refund never exceeds what was paid, so no
  example can tell that mutant from the fixed program.

The same assertions, the random-order check and the AI program's known four
issues and money at stake are automated tests:

```powershell
node --test tests/desk.test.mjs
```

## Run it locally

```powershell
node scripts/serve.mjs
```

Then open http://localhost:3000. To sign in against the preview backend from
this local page, write a `config.js` first with the values that
`aws amplifygen3 backend info -e preview` prints:

```powershell
$env:AMPLIFY_BACKEND_URL = "<BackendUrl>"; $env:AMPLIFY_BACKEND_PUBLISHABLE_KEY = "<PublishableKey>"; node scripts/write-config.mjs
```

Port 3000 is listed as a trusted origin for the preview backend, so a page
served this way can sign in against it.

## Deploy to AWS Amplify

The app is connected to this GitHub repository. A push to `main` deploys the
preview environment: Amplify clones the commit, applies pending migrations,
runs the build command (which writes `config.js`) and publishes `public/`.
Pull requests get their own deployment too. The production environment tracks
a `release` branch that does not exist yet, so nothing deploys to production
until that branch is pushed or the production branch is changed.

```powershell
git push origin main
aws amplifygen3 deployment list --env preview
```

Prerequisites for the CLI: AWS CLI v2 (latest) signed in with `aws login`, and
the `aws-amplify` skill from the AWS Agent Toolkit if you work with an AI agent.
A manual `aws amplifygen3 deploy` still works, but it runs against a separate
database branch (`source-upload`), not the one the git deploys use, so accounts
and saved data differ between the two.

Production (`release` branch, or `aws amplifygen3 app edit --git-branch main`)
gets its own empty database and its own users.

## Keeping the backend awake

On the Basic (free) plan a backend is paused after 7 days without use; it keeps
its data but refuses sign-in until `aws amplifygen3 backend resume`. A GitHub
Actions job (`.github/workflows/keep-awake.yml`) runs `scripts/keep-awake.mjs`
once a day: it reads the live page's `config.js`, calls the backend's `/health`
and makes one anonymous read that the database must refuse with `42501`. It
needs no secrets. A failed run emails the repository owner. GitHub disables
scheduled workflows after 60 days without repository activity, so a long pause
in development needs a push or a manual run.

To remove the app, its environments and the backend with all of its data:

```powershell
aws amplifygen3 app delete --app acceptance-desk --yes
```

## License

MIT, see `LICENSE`.
