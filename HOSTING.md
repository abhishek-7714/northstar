# Hosting Northstar

## What it needs (and why this decides where you can host it)
Northstar is **one long-running Node process** with a **local SQLite database** and an **in-process 10-minute scheduler**.
So it needs: a host that keeps a process running, a **persistent disk**, and **exactly one instance**.
It does **not** fit serverless platforms (Vercel, Netlify, Lambda): there is no persistent disk and no always-on scheduler there.
(To go serverless you would replace SQLite with Postgres and the scheduler with the platform's cron. That is a real change, not a setting.)

## Fastest options
| Option | Notes |
|---|---|
| **Any VPS** (Hetzner, DigitalOcean, EC2) + Docker | Simplest and cheapest. `docker compose up -d`, put Caddy/nginx in front for HTTPS. |
| **Fly.io** | `fly launch` (uses the Dockerfile), `fly volumes create data`, mount at `/app/.data`, keep 1 machine. |
| **Railway / Render** | Deploy from the Dockerfile, attach a persistent disk/volume mounted at `/app/.data`, instance count = 1. |

## Steps (Docker, any host)
1. `cp .env.example .env` and fill in only what you need. Everything is optional.
2. `docker compose up -d --build` (app on port 3000, data in the `northstar-data` volume).
3. Put HTTPS in front (Caddy: `northstar.example.com { reverse_proxy localhost:3000 }`).
4. Check `GET /api/health` → `{"ok":true,...}`.
   The first refresh starts a few seconds after boot; the first full run takes about 3 minutes.

## Settings that matter
| Variable | Purpose |
|---|---|
| `NORTHSTAR_ACCESS_PASSWORD` | Optional login (HTTP Basic, user `northstar`). Unset = open. Your data here is fictional, so open is acceptable; set it if you don't want strangers triggering refreshes or using the UI. |
| `ATLASSIAN_BASE_URL` / `ATLASSIAN_EMAIL` / `ATLASSIAN_API_TOKEN` | Switches Confluence/Jira from the snapshot to **live** reads. |
| `ATLASSIAN_ALLOW_WRITE=true` | Allows approved proposals to be posted as Confluence comments (see below). |
| `GUARDIAN_API_KEY`, `NEWSAPI_KEY`, `GNEWS_API_KEY`, `NEWSDATA_API_KEY`, `SEC_USER_AGENT`, `EVENT_REGISTRY_API_KEY` | Optional news providers; each shows "Needs credentials" until set. Enter these in the host's dashboard, never in the repo. |
| `ANTHROPIC_API_KEY` | Optional LLM verification of analysis. |
| `NORTHSTAR_STATE_DIR` / `NORTHSTAR_DB_PATH` | Where data lives. Must be on a persistent volume. |

## Confluence permissions (read-only → comment)
Default is **read-only**. To allow write-back, three things must all be true: credentials configured, `ATLASSIAN_ALLOW_WRITE=true` on the server, and the **Permission level** in Settings → Confluence set to "Read + comment on approval".
Even then, nothing posts by itself: you approve a proposal, press "Review and post comment…", see the exact text, and confirm. Northstar creates one **footer comment** labelled "Proposed by Northstar (AI), approved by <name>" and never edits a page body.
**Use a dedicated Atlassian service account** that can read the space and *add comments only*. A classic API token inherits every permission of the account it belongs to, so the account is your real permission boundary.
On a public deployment with no login, write-back is refused (anyone with the URL could post comments using your token) unless you set a password or `NORTHSTAR_ALLOW_OPEN_WRITE=true`.

## Operating notes
- **Back up** the volume (`/app/.data`: `northstar.db` + `state.json`). `docker run --rm -v northstar-data:/d -v $PWD:/b alpine tar czf /b/northstar-backup.tgz -C /d .`
- **Redeploys are safe**: data persists, and a job interrupted by a restart is detected as abandoned (heartbeat) within about 75 seconds; the next scheduled run replaces it.
- **Scaling**: don't run two web instances against one database; run one instance.
- **Logs**: `docker logs <container>` shows `[northstar] scheduled refresh …` lines. Job history and source health are in Settings → Source engine.
