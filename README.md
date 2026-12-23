# CHIP 2.0 Dashboard

Redesign of the CHIP 2.0 (CHIPV2-Web) dashboard, built from the Samasta prototype. It is split into two projects that are built and deployed separately:

| Folder | What | Local port |
| --- | --- | --- |
| `chip-dashboard-web/` | React 18 + Vite + TypeScript, [Medusa UI](https://docs.medusajs.com/ui) with its stock theme (Inter, Medusa colour tokens) and the CHIP primary #3768B5, TanStack Query, Recharts | 5180 |
| `chip-dashboard-api/` | Go 1.26 API (standard library + pgx and x/crypto) | 8090 |

Ports 3000 and 5173 belong to another project on this machine, so don't use them here.

## Running locally

Run everything natively, without Docker. `.claude/launch.json` defines the `db`, `api` and `web` dev servers.

**Database:** a portable PostgreSQL 17 lives in `~/.local/postgres`, with its data in `~/.local/share/chip-pg`. It listens on 127.0.0.1:5434, because 5433 belongs to another project. `chip-dashboard-api/.env.local` (gitignored) holds the local `DATABASE_URL`. The API creates its tables on startup.

```bash
~/.local/postgres/bin/postgres -D ~/.local/share/chip-pg
```

```bash
~/.local/go/bin/go -C chip-dashboard-api run ./cmd/api
```

`go.mod` pins Go 1.26.11, which the Go command downloads automatically the first time.

```bash
npm --prefix chip-dashboard-web install && npm --prefix chip-dashboard-web run dev
```

Open http://localhost:5180. In development Vite proxies `/api` to the API on 8090. For other setups, set `VITE_API_BASE` in the web app and `ALLOWED_ORIGINS` / `API_ADDR` on the API (see `chip-dashboard-api/cmd/api/main.go`).

## Sign-in and accounts

- **Registration** (`/register`): name, official email, mobile, role, state, optional district, employee ID and password. New accounts are **pending** until a State Admin approves them.
- **Approval** (Settings → User approvals): an active **State Admin** approves (confirming the role), rejects, deactivates or reactivates accounts in their own state. Deactivating someone signs them out immediately. The list refreshes on its own, and the sidebar shows how many requests are pending.
- **Sign-in:** email + password. Passwords are hashed with Argon2id. After 5 wrong passwords from one network (IPv4 address or IPv6 /64), that network can't sign in to the account for 15 minutes; other networks still can. 50 wrong passwords from all networks within 15 minutes lock the whole account. Sign-in and registration are rate-limited per IP address. Unknown emails, wrong passwords and locked accounts all get the same answer, so sign-in doesn't reveal who has an account.
- **Sessions:** a random token in an HttpOnly, SameSite=Lax cookie (`__Host-` prefixed and Secure over https). The database stores only the token's SHA-256 hash. Sessions end after 8 hours idle or 7 days at most.
- **CSRF:** every state-changing request must send `X-CHIP-Request: 1`.
- **Access:** every data endpoint requires an active user, and users only see their own state.
- **First admin:** create it with the CLI (prompts for the password):

```bash
~/.local/go/bin/go -C chip-dashboard-api run ./cmd/admin create-admin -email you@example.org -name "Full Name" -state rajasthan -mobile 9876543210 -employee-id EMP-1
```

Not built yet: password reset, email verification, multi-factor sign-in, and an audit log of admin actions.

## Checks

GitHub Actions runs these on every pull request and on `main`, including the Postgres tests and a `gofmt` check (`.github/workflows/ci.yml`). To run them locally:

```bash
~/.local/go/bin/go -C chip-dashboard-api vet ./... && ~/.local/go/bin/go -C chip-dashboard-api test -race ./...
```

To also run the Postgres integration tests, point `TEST_DATABASE_URL` at a server where the user can create databases (the local `DATABASE_URL` works).

```bash
npm --prefix chip-dashboard-web run build
```

## Map data

District maps use **Census 2011 district boundaries from the [DataMeet India community](https://github.com/datameet/maps)**, licensed under [CC BY 2.5 India](https://creativecommons.org/licenses/by/2.5/in/). The credit is shown under every map. `chip-dashboard-api/tools/boundaries/build.py` turns the DataMeet shapefile into the simplified per-state files in `internal/fixtures/data/boundaries/` (stdlib Python only; see the script header).

Because they are 2011 boundaries, Palghar (formed in 2014) appears as part of Thane, and Mumbai City and Mumbai Suburban are drawn together as Mumbai. Districts with no figures show as "No data".

## Status — Milestone 1

Done:

- App shell: sidebar (collapsible), top bar with state switcher (Rajasthan, Karnataka, Maharashtra), notifications, light/dark mode and export menu.
- **State Health Overview**: programme status, quick actions, KPIs, district performance map by ANC4+ / immunization / NCD, insights, registrations, NCD yield, attention queue, coverage trend, recent activity.
- **Programme dashboards** for all 8 programmes:
  - Program View: indicator rail, stat cards, district map and district table (paginated, CSV download).
  - Cascade View: summary tiles and funnel, with previous-period and other-cascade comparison.
  - Trend View: up to 3 indicators (with Death shown on its own), 30 days / 12 weeks / 12 months / custom range, geography filter, full screen, CSV download.
  - Critical Alerts: alert groups, drill-down by division, district, taluk and PHC with search, and an **Initiate action** form that saves to the API.
  - Analytics: placeholder, as in the prototype.
- **Action Tracker**: the state's actions raised from alerts (saved in Postgres), with open, overdue and done views and programme and text filters. The person who raised an action, or a State Admin, can mark it done or reopen it. The sidebar and overview show the number of open actions.

The API serves sample data ported from the prototype. The web app labels it (a notice on the overview and programme pages, the notifications panel and CSV file names) for as long as `fixtures.SampleData` is true. Golden tests check the Go port against the prototype's own JavaScript, so the numbers match the design.

Not yet:

- Other modules (Incentives, Reports, Users, Geographies, Facilities, Settings) show a "next on the roadmap" page.
- The financial year selector and the Cascade View period selector are left out until the API has figures for more than one period.
- PNG/PDF export, global search and quick actions show a "coming soon" toast.
