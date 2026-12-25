# money-tracker-frontend

React + Vite frontend of the personal money tracker. It runs on the Raspberry Pi
**prazo-pi** on the home network: the API (`money-tracker-api`) serves this build
from the same origin at **http://prazo-pi.local:3010**. There is no login: anyone on
the home Wi-Fi can open it, on purpose. Nothing is exposed to the internet.

Pages: Dashboard (`/`), Update balances (`/update`), Income (`/income`), Accounts (`/accounts`).

What you type in Update balances and Income is kept in the browser for 7 days (`src/draft.js`) and restored after a
reload, with a note and a Discard button, until it is saved. If balances were saved elsewhere since, the draft is not put in the
form but offered (Restore or Discard), and it never brings back a date on or before the newest snapshot. The dashboard shows the API's month-end projection.

## Development

```bash
npm ci
npm run dev        # Vite proxies /api to http://localhost:3000 (a locally running API)
API_PROXY_TARGET=http://prazo-pi.local:3010 npm run dev   # or against the Pi
npm run lint
npm test
npm run build      # → dist/
```

Leave `VITE_API_URL` unset: the app calls its own origin (`/api/...`).

## Deploy on prazo-pi

The build lives in `/opt/money-tracker/frontend/dist`, which the API serves
(`STATIC_DIR` in `/etc/money-tracker.env`). To deploy a change, commit it on `main` and run:

```bash
npm run deploy     # pushes main, then pulls and builds on prazo-pi over ssh
```

It refuses to run with uncommitted changes or off `main`. Manual equivalent:

```bash
ssh prazo-pi
cd /opt/money-tracker/frontend && git pull && npm ci && npm run build
```

No restart is needed (files are read from disk). Full setup, backups and restore:
see `deploy/README.md` in `money-tracker-api`.

## History

Until November 2026 the app was on GitHub Pages (money.singledev.eu) with the API
on Render and a magic-link login. `.github/workflows/deploy.yml` (GitHub Pages) now
only runs manually (`workflow_dispatch`) and is kept until that setup is retired.
