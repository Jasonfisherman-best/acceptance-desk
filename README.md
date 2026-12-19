# AI Delivery Acceptance Desk

A one-page desk where a business owner checks work delivered by an AI coding
agent against their own rules before it ships. The demo checks an AI-written
refund calculator against five refund rules (return window and fee, coupon
split, shipping, never-more-than-paid, rounding) on example orders, breaks each
refund into five steps, and lists what is wrong sorted by the money at stake.

Built for the AWS **"Amplify Your Ideas"** competition and hosted on
AWS Amplify Gen 3.

Live preview: https://preview-ub7h--acceptance-desk.amplify.app

## What is in this repository

| Path | Purpose |
| --- | --- |
| `public/index.html`, `public/app.js` | The page and the check runner. |
| `public/rules.js` | The five refund rules and example orders with the owner's expected refunds. |
| `public/steps.js` | The refund worked out in five steps, one step per rule. |
| `public/refund-new.js` | The AI-written refund code under test. |
| `migrations/*.sql` | Database schema as numbered SQL migrations: tables, grants, row level security. |
| `amplify.jsonc` | Amplify Gen 3 app configuration: deploy block and sign-in settings. |
| `proof/` | Command outputs kept as competition proof (skill install, plugin install, backend deploy). |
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

The page does not use the backend yet; connecting it is the next step.

## Run it locally

There is nothing to build. Serve the `public/` folder with any static file
server, for example:

```powershell
npx serve public
```

Port 3000 is listed as a trusted origin for the preview backend, so a page
served this way can sign in against it.

## Deploy to AWS Amplify

Prerequisites: AWS CLI v2 (latest) signed in with `aws login`, and the
`aws-amplify` skill from the AWS Agent Toolkit if you deploy with an AI agent.

```powershell
# deploys to the preview environment: applies pending migrations, then publishes public/
aws amplifygen3 deploy
```

The first deploy created the backend. The CLI prints the `Visit:` URL when the
deployment succeeds. Production (`aws amplifygen3 deploy -e production`) gets
its own empty database and its own users.

To remove the app, its environments and the backend with all of its data:

```powershell
aws amplifygen3 app delete --app acceptance-desk --yes
```

## License

MIT, see `LICENSE`.
