# CHIP 2.0 Dashboard

Redesign of the CHIP 2.0 (CHIPV2-Web) dashboard, built from the Samasta prototype. It is split into two projects that are built and deployed separately:

| Folder | What | Local port |
| --- | --- | --- |
| `chip-dashboard-web/` | React 18 + Vite + TypeScript, [Medusa UI](https://docs.medusajs.com/ui) themed with the CHIP design tokens, TanStack Query, Recharts | 5180 |
| `chip-dashboard-api/` | Go 1.23 API, standard library only | 8090 |

Ports 3000 and 5173 belong to another project on this machine, so don't use them here.

## Running locally

Run both natively, without Docker. `.claude/launch.json` defines the `api` and `web` dev servers.

```bash
~/.local/go/bin/go -C chip-dashboard-api run ./cmd/api
```

```bash
npm --prefix chip-dashboard-web install && npm --prefix chip-dashboard-web run dev
```

Open http://localhost:5180. In development Vite proxies `/api` to the API on 8090. For other setups, set `VITE_API_BASE` in the web app and `ALLOWED_ORIGINS` / `API_ADDR` on the API (see `chip-dashboard-api/cmd/api/main.go`).

## Checks

```bash
~/.local/go/bin/go -C chip-dashboard-api vet ./... && ~/.local/go/bin/go -C chip-dashboard-api test -race ./...
```

```bash
npm --prefix chip-dashboard-web run build
```

## Status — Milestone 1

Done:

- App shell: sidebar (collapsible), top bar with state switcher (Rajasthan, Karnataka, Maharashtra), financial year, notifications, light/dark mode and export menu.
- **State Health Overview**: programme status, quick actions, KPIs, district performance by ANC4+ / immunization / NCD, insights, registrations, NCD yield, attention queue, coverage trend, recent activity.
- **Programme dashboards** for all 8 programmes:
  - Program View: indicator rail, stat cards, district table (paginated, CSV download), status tiles.
  - Cascade View: funnel, previous-period and other-cascade comparison, drop-off by district with block breakdown, filters, sort and CSV export. Clicking a stage shows its drop-off in the table.
  - Trend View: up to 3 indicators (with Death shown on its own), 30 days / 12 weeks / 12 months / custom range, geography filter, full screen, CSV download.
  - Critical Alerts: alert groups, drill-down by division, district, taluk and PHC with search, and an **Initiate action** form that saves to the API.
  - Analytics: placeholder, as in the prototype.

The API serves sample data ported from the prototype. Golden tests check the Go port against the prototype's own JavaScript, so the numbers match the design.

Not yet:

- District maps: tiles stand in for the choropleth until public district boundaries are added.
- Other modules (Incentives, Action Tracker, Reports, Users, Geographies, Facilities, Settings) show a "next on the roadmap" page.
- No authentication, and actions are kept in memory, so they are lost when the API restarts. Both are required before this runs anywhere but a developer machine.
- PNG/PDF export, global search and quick actions show a "coming soon" toast.
