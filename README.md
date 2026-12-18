# AI Delivery Acceptance Desk

A one-page "coming soon" site for **AI Delivery Acceptance Desk**: a desk where
work delivered by AI agents gets checked and signed off before it ships.

Built for the AWS **"Amplify Your Ideas"** competition and hosted on
AWS Amplify Gen 3.

Live preview: https://preview-ub7h--acceptance-desk.amplify.app

## What is in this repository

| Path | Purpose |
| --- | --- |
| `public/index.html` | The whole site: one static HTML page (styles inline, two Google Fonts). |
| `amplify.jsonc` | Amplify Gen 3 app configuration written by `aws amplifygen3 create`. |
| `proof/skill-install.txt` | Output of the `aws agent-toolkit add-skill` step, kept as competition proof. |
| `CLAUDE.md` | Rules for the AI coding agent (AWS Agent Toolkit starter rules). |
| `LICENSE` | MIT. |

## Run it locally

There is nothing to build. Open `public/index.html` in a browser, or serve the
folder with any static file server, for example:

```powershell
npx serve public
```

## Deploy to AWS Amplify

Prerequisites: AWS CLI v2 (latest) signed in with `aws login`, and the
`aws-amplify` skill from the AWS Agent Toolkit if you deploy with an AI agent.

```powershell
# first time only: creates the app and writes amplify.jsonc
aws amplifygen3 create --name acceptance-desk

# every deploy: publishes the public/ folder as-is to the preview environment
aws amplifygen3 deploy --prebuilt public
```

The CLI prints the `Visit:` URL when the deployment succeeds. To remove the
app and all of its environments when you are done:

```powershell
aws amplifygen3 app delete --app acceptance-desk --yes
```

## License

MIT, see `LICENSE`.
