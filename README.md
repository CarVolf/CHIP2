# CHIP 2.0 Dashboard

Redesign of the CHIP 2.0 (CHIPV2-Web) dashboard. It is split into two projects that are built and deployed separately:

| Folder | What | Local port |
| --- | --- | --- |
| `chip-dashboard-web/` | React + Vite front end | 5180 |
| `chip-dashboard-api/` | Go API (standard library only) | 8090 |

Ports 3000 and 5173 belong to another project on this machine, so don't use them here.

## Running locally

Run both projects natively, without Docker. `.claude/launch.json` defines the `api` and `web` dev servers.

```bash
~/.local/go/bin/go -C chip-dashboard-api run ./cmd/api
```

```bash
npm --prefix chip-dashboard-web run dev
```

## Status

The repository started fresh on 2026-11-26. Neither project has been scaffolded yet.
