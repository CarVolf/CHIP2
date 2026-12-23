import { ArrowDownTray, ChevronLeftMini, Plus, Target } from "@medusajs/icons"
import { Text, Tooltip, toast } from "@medusajs/ui"
import { Button, IconButton, Input } from "@/components/controls"
import { useMemo, useState } from "react"
import { Link, useParams } from "react-router"
import { Card, DeltaChip, ErrorState, ProgressBar, SkeletonBlock, tint } from "@/components/ui"
import { useGeo, useMeta } from "@/lib/api"
import { formatInt } from "@/lib/format"
import type { Division, GeoLevel } from "@/lib/types"
import { NotFoundPage } from "../../ComingSoonPage"
import { useProgramCtx } from "../ProgramLayout"
import { InitiateActionModal, type ActionTarget } from "./AlertActionPage"

type Sel = { division?: string; district?: string; block?: string; phc?: string }
type Col = { key: keyof Sel; label: string; level: GeoLevel; color: string; empty: string }

const COLS: Col[] = [
  { key: "division", label: "Divisions", level: "Division", color: "var(--tag-blue-icon)", empty: "" },
  { key: "district", label: "Districts", level: "District", color: "var(--fg-interactive)", empty: "Select a division to view its districts." },
  { key: "block", label: "Taluks", level: "Taluk", color: "var(--tag-green-icon)", empty: "Select a district to view its taluks." },
  { key: "phc", label: "PHCs", level: "PHC", color: "var(--tag-orange-icon)", empty: "Select a taluk to view its PHCs." },
]

/** The state's coverage: its divisions averaged by count, as the API does for every level below. */
const statePct = (divisions: Division[]) => {
  const count = divisions.reduce((n, d) => n + d.count, 0)
  return Math.round(divisions.reduce((n, d) => n + d.pct * d.count, 0) / (count || 1))
}

export function AlertDrillPage() {
  const { state, program } = useProgramCtx()
  const { alert: alertParam } = useParams()
  const { data: meta } = useMeta()
  const geo = useGeo(state)
  const [sel, setSel] = useState<Sel>({})
  const [q, setQ] = useState("")
  const [actionFor, setActionFor] = useState<ActionTarget | null>(null)

  const alert = program.alertGroups.flatMap((g) => g.items).find((a) => String(a.index) === alertParam)
  const stateName = meta?.states.find((s) => s.key === state)?.name ?? "State"

  const tree = geo.data?.divisions ?? []
  const division = tree.find((d) => d.id === sel.division)
  const district = division?.districts.find((d) => d.id === sel.district)
  const block = district?.blocks.find((b) => b.id === sel.block)

  type Item = { id: string; name: string; pct: number; count: number }
  const columns: Item[][] = [
    tree.map((d) => ({ id: d.id, name: d.name, pct: d.pct, count: d.count })),
    division?.districts.map((d) => ({ id: d.id, name: d.name, pct: d.pct, count: d.count })) ?? [],
    district?.blocks.map((b) => ({ id: b.id, name: b.name, pct: b.pct, count: b.count })) ?? [],
    block?.phcs.map((p) => ({ id: p.name, name: p.name, pct: p.pct, count: p.count })) ?? [],
  ]

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase()
    if (!needle) return []
    const out: { name: string; type: string; sel: Sel }[] = []
    for (const v of tree) {
      if (v.name.toLowerCase().includes(needle)) out.push({ name: v.name, type: "Division", sel: { division: v.id } })
      for (const d of v.districts) {
        if (d.name.toLowerCase().includes(needle)) out.push({ name: d.name, type: "District", sel: { division: v.id, district: d.id } })
        for (const b of d.blocks) {
          if (b.name.toLowerCase().includes(needle)) out.push({ name: b.name, type: "Taluk", sel: { division: v.id, district: d.id, block: b.id } })
          for (const p of b.phcs) if (p.name.toLowerCase().includes(needle)) out.push({ name: p.name, type: "PHC", sel: { division: v.id, district: d.id, block: b.id, phc: p.name } })
        }
      }
    }
    return out.slice(0, 30)
  }, [q, tree])

  if (!alert) return <NotFoundPage />

  const pick = (col: number, id: string) => {
    const keys: (keyof Sel)[] = ["division", "district", "block", "phc"]
    const next: Sel = {}
    for (let i = 0; i < col; i++) next[keys[i]!] = sel[keys[i]!]
    next[keys[col]!] = id
    setSel(next)
  }

  const goAction = (name: string, level: GeoLevel, pct: number) => setActionFor({ name, level, value: `${pct}%`, indicator: alert.indicator })

  const target = block ?? district ?? division
  const targetLevel: GeoLevel = block ? "Taluk" : district ? "District" : division ? "Division" : "State"

  return (
    <Card>
      <InitiateActionModal target={actionFor} onClose={() => setActionFor(null)} />
      <div className="px-3 pb-3 pt-3">
        <Link to=".." relative="path" className="text-ui-fg-interactive inline-flex items-center gap-0.5 text-xs font-medium hover:underline">
          <ChevronLeftMini /> Back to alerts
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Text weight="plus" className="text-[18px]">
              {alert.name}
            </Text>
            <span className="tabular rounded-md px-2 py-0.5 text-xs font-semibold" style={{ background: tint("var(--tag-red-icon)", 11, "transparent"), color: "var(--tag-red-icon)" }}>
              {alert.value}
            </span>
          </div>
          <DeltaChip up={alert.up} bad={alert.bad}>
            {alert.delta} vs last month
          </DeltaChip>
        </div>
        <Text size="small" className="text-ui-fg-subtle mt-1">
          {alert.desc}
        </Text>
      </div>

      <div className="border-ui-border-base flex flex-wrap items-end justify-between gap-3 border-t px-3 py-3">
        <div>
          <Text weight="plus">Geographic distribution</Text>
          <Text size="xsmall" className="text-ui-fg-muted">
            {stateName} → Division → District → Taluk → PHC
          </Text>
        </div>
        <div className="relative w-full max-w-xs">
          <Input type="search" size="small" placeholder="Search division, district, taluk or PHC" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search geography" />
          {q.trim() && (
            <div className="bg-ui-bg-base shadow-elevation-flyout absolute right-0 top-full z-10 mt-1 max-h-72 w-full overflow-y-auto rounded-lg p-1">
              {results.length === 0 ? (
                <Text size="small" className="text-ui-fg-muted px-3 py-2">
                  No matches
                </Text>
              ) : (
                results.map((r) => (
                  <button
                    key={`${r.type}-${r.name}`}
                    type="button"
                    onClick={() => {
                      setSel(r.sel)
                      setQ("")
                    }}
                    className="hover:bg-ui-bg-base-hover flex w-full items-center justify-between gap-2 rounded-md px-3 py-1.5 text-left text-[13px]"
                  >
                    {r.name}
                    <span className="text-ui-fg-muted text-[11px]">{r.type}</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {geo.error ? (
        <ErrorState error={geo.error} onRetry={() => geo.refetch()} />
      ) : !geo.data ? (
        <SkeletonBlock className="mx-3 mb-5 h-80" />
      ) : (
        <div className="border-ui-border-base grid grid-cols-1 border-t md:grid-cols-2 xl:grid-cols-4">
          {COLS.map((c, ci) => {
            const items = columns[ci]!
            const selectedId = sel[c.key]
            return (
              <section key={c.key} aria-label={c.label} className="border-ui-border-base flex min-h-[320px] flex-col border-b md:border-r">
                <h3 className="px-3 pb-2 pt-3 text-[11px] font-semibold uppercase tracking-wider" style={{ color: c.color }}>
                  {c.label}
                </h3>
                <div className="flex max-h-[420px] flex-col gap-2 overflow-y-auto px-3 pb-3">
                  {items.length === 0 ? (
                    <Text size="xsmall" className="text-ui-fg-muted px-1">
                      {c.empty}
                    </Text>
                  ) : (
                    items.map((it) => {
                      const on = selectedId === it.id
                      return (
                        <div
                          key={it.id}
                          className="rounded-xl border px-3 py-2.5 transition-colors"
                          style={on ? { borderColor: c.color, background: tint(c.color, 8) } : { borderColor: "var(--border-base)", background: "var(--bg-base)" }}
                        >
                          <button type="button" onClick={() => pick(ci, it.id)} aria-pressed={on} className="block w-full rounded text-left outline-none focus-visible:shadow-borders-interactive-with-focus">
                            <span className="block truncate text-[13px] font-medium">{it.name}</span>
                            <span className="mt-1 flex items-baseline justify-between">
                              <span className="tabular text-[17px] font-semibold">{formatInt(it.count)}</span>
                              <span className="tabular text-ui-fg-subtle text-xs">{it.pct}%</span>
                            </span>
                            <span className="mt-1.5 block">
                              <ProgressBar value={it.pct} color={c.color} track="var(--bg-component)" height={5} />
                            </span>
                          </button>
                          <div className="mt-1.5 flex justify-end gap-1">
                            <Tooltip content={`Initiate action for ${it.name}`}>
                              <IconButton size="2xsmall" variant="transparent" aria-label={`Initiate action for ${it.name}`} onClick={() => goAction(it.name, c.level, it.pct)}>
                                <Target />
                              </IconButton>
                            </Tooltip>
                            <Tooltip content="Download line list">
                              <IconButton size="2xsmall" variant="transparent" aria-label={`Download line list for ${it.name}`} onClick={() => toast.info("Line lists are coming in a later milestone")}>
                                <ArrowDownTray />
                              </IconButton>
                            </Tooltip>
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>
              </section>
            )
          })}
        </div>
      )}

      <div className="bg-ui-bg-subtle flex flex-wrap items-center justify-between gap-3 rounded-b-xl px-3 py-3">
        <Text size="xsmall" className="text-ui-fg-muted">
          Coverage shown as % of registered against target
        </Text>
        <Button size="small" disabled={!geo.data} onClick={() => (target ? goAction(target.name, targetLevel, target.pct) : goAction(stateName, "State", statePct(tree)))}>
          <Plus />
          Initiate action{target ? ` for ${target.name}` : ""}
        </Button>
      </div>
    </Card>
  )
}
