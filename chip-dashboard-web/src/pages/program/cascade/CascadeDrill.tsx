import { ChevronRightMini, Target, XMark } from "@medusajs/icons"
import { Button, IconButton, Text, Tooltip } from "@medusajs/ui"
import { useState } from "react"
import { useNavigate } from "react-router"
import { Card, ErrorState, ProgressBar, SkeletonBlock, STATUS_COLORS, STATUS_INK, tint } from "@/components/ui"
import { useGeo, useMeta } from "@/lib/api"
import { formatInt } from "@/lib/format"

const statusOf = (p: number): "ok" | "mid" | "low" => (p >= 80 ? "ok" : p >= 65 ? "mid" : "low")
const KPI_COLORS = ["#3768B5", "#3D8C40", "#DCB117", "#9333EA"]

/** Drill a cascade stage down Division → District → Block (prototype: cvDrill). */
export function CascadeDrill({
  state,
  stageIndex,
  stage,
  stageVs,
  onClose,
}: {
  state: string
  stageIndex: number
  stage: { name: string; value: number }
  stageVs: number
  onClose: () => void
}) {
  const navigate = useNavigate()
  const { data: meta } = useMeta()
  const geo = useGeo(state)
  const [path, setPath] = useState<{ division?: string; district?: string }>({})
  const stateName = meta?.states.find((s) => s.key === state)?.name ?? "State"

  if (geo.error) return <Card><ErrorState error={geo.error} onRetry={() => geo.refetch()} /></Card>
  if (!geo.data) return <SkeletonBlock className="h-80" />

  const divisions = geo.data.divisions
  const total = divisions.reduce((a, d) => a + d.count, 0) || 1
  const people = (count: number) => formatInt(Math.round((stage.value * count) / total))
  const div = path.division ? divisions.find((d) => d.id === path.division) : undefined
  const dist = div && path.district ? div.districts.find((d) => d.id === path.district) : undefined
  const cur = dist ?? div

  type Item = { key: string; name: string; count: number; pct: number; level: "Division" | "District" | "Block"; sub: string; go?: () => void }
  const items: Item[] = !div
    ? divisions.map((v) => ({ key: v.id, name: v.name, count: v.count, pct: v.pct, level: "Division", sub: `${v.districts.length} districts`, go: () => setPath({ division: v.id }) }))
    : !dist
      ? div.districts.map((d) => ({ key: d.id, name: d.name, count: d.count, pct: d.pct, level: "District", sub: `${d.blocks.length} blocks`, go: () => setPath({ division: div.id, district: d.id }) }))
      : dist.blocks.map((b) => ({ key: b.id, name: b.name, count: b.count, pct: b.pct, level: "Block", sub: `${b.phcs.length} PHCs` }))
  items.sort((a, b) => b.pct - a.pct)

  const crumbs = [{ label: stateName, go: () => setPath({}) }, ...(div ? [{ label: div.name, go: () => setPath({ division: div.id }) }] : []), ...(dist ? [{ label: dist.name, go: () => {} }] : [])]
  const stats = [
    ["Current Level", cur?.name ?? stateName],
    ["Total Achievement", cur ? people(cur.count) : formatInt(stage.value)],
    ["Overall Performance", `${cur?.pct ?? stageVs}%`],
    ["Showing", !div ? "Divisions" : !dist ? "Districts" : "Blocks"],
  ] as const

  return (
    <Card>
      <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-4">
        <div>
          <Text weight="plus" className="text-[15px]">
            Stage {stageIndex + 1} · {stage.name}
          </Text>
          <nav aria-label="Drill-down path" className="mt-2 flex flex-wrap items-center gap-1">
            {crumbs.map((c, i) => (
              <span key={c.label} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={c.go}
                  aria-current={i === crumbs.length - 1 ? "location" : undefined}
                  className={
                    i === crumbs.length - 1
                      ? "bg-chip-primary-50 text-chip-primary rounded-md border border-[color-mix(in_srgb,var(--chip-primary)_30%,transparent)] px-2.5 py-1 text-xs font-medium"
                      : "border-ui-border-base text-ui-fg-subtle hover:bg-ui-bg-base-hover rounded-md border px-2.5 py-1 text-xs font-medium"
                  }
                >
                  {c.label}
                </button>
                {i < crumbs.length - 1 && <ChevronRightMini className="text-ui-fg-muted" />}
              </span>
            ))}
          </nav>
        </div>
        <Button variant="secondary" size="small" onClick={onClose}>
          <XMark />
          Close drill-down
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-3 px-5 lg:grid-cols-4">
        {stats.map(([label, value], i) => (
          <div key={label} className="rounded-lg border px-3 py-2" style={{ background: tint(KPI_COLORS[i]!, 7), borderColor: tint(KPI_COLORS[i]!, 18, "transparent") }}>
            <Text size="xsmall" className="text-ui-fg-subtle">
              {label}
            </Text>
            <div className="tabular truncate text-[15px] font-semibold">{value}</div>
          </div>
        ))}
      </div>
      <ol className="flex flex-col gap-2 p-5">
        {items.map((g, i) => {
          const st = statusOf(g.pct)
          const content = (
            <>
              <span className="tabular text-ui-fg-muted w-5 text-right text-xs">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium">{g.name}</span>
                <span className="text-ui-fg-muted block truncate text-[11px]">
                  {g.level} · {people(g.count)} people · {g.sub}
                  {g.go && " · click to drill down"}
                </span>
                <span className="mt-1.5 block max-w-md">
                  <ProgressBar value={g.pct} color={tint(STATUS_COLORS[st], 60)} track="var(--bg-component)" height={5} />
                </span>
              </span>
              <span className="tabular min-w-12 rounded-full px-2.5 py-0.5 text-center text-xs font-semibold" style={{ background: tint(STATUS_COLORS[st], 18, "transparent"), color: STATUS_INK[st] }}>
                {g.pct}%
              </span>
            </>
          )
          return (
            <li key={g.key} className="border-ui-border-base flex items-center gap-2 rounded-xl border pr-2">
              {g.go ? (
                <button type="button" onClick={g.go} className="hover:bg-ui-bg-base-hover flex flex-1 items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-left outline-none focus-visible:shadow-borders-interactive-with-focus">
                  {content}
                </button>
              ) : (
                <div className="flex flex-1 items-center gap-3.5 px-3.5 py-2.5">{content}</div>
              )}
              <Tooltip content={`Initiate action for ${g.name}`}>
                <IconButton
                  size="small"
                  variant="transparent"
                  aria-label={`Initiate action for ${g.name}`}
                  onClick={() => navigate(`../action?${new URLSearchParams({ name: g.name, level: g.level, value: `${g.pct}%`, indicator: stage.name })}`)}
                >
                  <Target className="text-chip-primary" />
                </IconButton>
              </Tooltip>
            </li>
          )
        })}
      </ol>
    </Card>
  )
}
