import { ArrowDownMini, ArrowDownTray, ChevronDown, ChevronRightMini, MagnifyingGlass, Target, XMark } from "@medusajs/icons"
import { Button, DropdownMenu, IconButton, Input, Text, Tooltip, clx } from "@medusajs/ui"
import { useMemo, useState } from "react"
import { useNavigate } from "react-router"
import { Card, ErrorState, ProgressBar, Segmented, SkeletonBlock, STATUS_COLORS, STATUS_INK, tint } from "@/components/ui"
import { useCascade, useGeo, useMeta } from "@/lib/api"
import { formatInt, formatShort } from "@/lib/format"
import type { CascadeBreakdown, ConversionStatus, Program } from "@/lib/types"
import { useProgramCtx } from "../ProgramLayout"
import { CascadeDrill } from "./CascadeDrill"

type Stage = { name: string; value: number }
type Compare = "off" | "period" | "cascade"
type Sort = "low" | "high" | "lost" | "az"

const CAT_COLORS = ["#3768B5", "#9333EA", "#0D9488"]
const SORTS: { value: Sort; label: string }[] = [
  { value: "low", label: "Lowest conversion first" },
  { value: "high", label: "Highest conversion first" },
  { value: "lost", label: "Most lost first" },
  { value: "az", label: "Name A–Z" },
]
const STATUS_CHIPS: { value: "all" | ConversionStatus; label: string; color: string }[] = [
  { value: "all", label: "All", color: "var(--fg-muted)" },
  { value: "low", label: "Critical", color: STATUS_COLORS.low },
  { value: "mid", label: "Needs attention", color: STATUS_COLORS.mid },
  { value: "ok", label: "On track", color: STATUS_COLORS.ok },
]

/** Stage tone vs the previous stage, as in the prototype: ≥90 on track, ≥70 attention. */
const stageTone = (pct: number): ConversionStatus => (pct >= 90 ? "ok" : pct >= 70 ? "mid" : "low")
const dropOf = (vals: number[], i: number) => (i ? 1 - vals[i]! / vals[i - 1]! : 0)
const biggestDrop = (vals: number[]) => vals.reduce((b, _, i) => (i && dropOf(vals, i) > dropOf(vals, b) ? i : b), 1)
const pct1 = (x: number) => `${Math.round(x * 1000) / 10}%`

export function CascadeTab() {
  const { state, program } = useProgramCtx()
  const { data: meta } = useMeta()
  const stateName = meta?.states.find((s) => s.key === state)?.name ?? ""
  const [cat, setCat] = useState(0)
  const [selected, setSelected] = useState(1) // stage whose inflow the table explains
  const [drill, setDrill] = useState<number | null>(null)
  const [period, setPeriod] = useState(0)
  const [compare, setCompare] = useState<Compare>("off")

  const cascade = program.cascades[Math.min(cat, program.cascades.length - 1)]!
  const stages = cascade.stages
  const vals = stages.map((s) => s.value)
  const tableStage = Math.max(selected, 1)
  const big = biggestDrop(vals)
  const last = stages.length - 1
  const other = program.cascades.length > 1 ? program.cascades[(cat + 1) % program.cascades.length] : undefined

  const breakdown = useCascade(state, program.key, cascade.index, tableStage, period)

  const pickCategory = (i: number) => {
    setCat(i)
    setSelected(1)
    setDrill(null)
  }
  const pickStage = (i: number) => {
    if (i === selected) setDrill(i)
    else {
      setSelected(i)
      setDrill(null)
    }
  }

  const compareOptions = [
    { value: "off" as const, label: "No compare" },
    { value: "period" as const, label: "Previous period" },
    ...(other ? [{ value: "cascade" as const, label: "Other cascade" }] : []),
  ]

  const summary = [
    { c: "#3768B5", label: `Start · ${stages[0]!.name}`, value: formatShort(vals[0]!), note: `Stage 1 of ${stages.length}` },
    { c: "#3D8C40", label: `End · ${stages[last]!.name}`, value: formatShort(vals[last]!), note: `Stage ${stages.length} of ${stages.length}` },
    { c: "#9333EA", label: "Overall conversion", value: `${((vals[last]! / vals[0]!) * 100).toFixed(1)}%`, note: `${formatInt(vals[0]! - vals[last]!)} lost from start to end` },
    { c: "#E42D23", label: "Biggest drop", value: pct1(dropOf(vals, big)), note: `${stages[big - 1]!.name} → ${stages[big]!.name}` },
  ]

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div>
          <Text weight="plus" className="text-[17px]">
            Cascade View
          </Text>
          <Text size="xsmall" className="text-ui-fg-subtle">
            {program.label} · {stateName} · {program.cascadePeriods[period]}
          </Text>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented label="Compare" size="small" options={compareOptions} value={compare} onChange={setCompare} />
          <DropdownMenu>
            <DropdownMenu.Trigger asChild>
              <Button variant="secondary" size="small">
                {program.cascadePeriods[period]}
                <ChevronDown className="text-ui-fg-muted" />
              </Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Content align="end">
              {program.cascadePeriods.map((p, i) => (
                <DropdownMenu.Item key={p} onClick={() => setPeriod(i)} className={clx(i === period && "text-chip-primary font-medium")}>
                  {p}
                </DropdownMenu.Item>
              ))}
            </DropdownMenu.Content>
          </DropdownMenu>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {summary.map((s) => (
          <div key={s.label} className="rounded-xl border px-4 py-3" style={{ background: tint(s.c, 7), borderColor: tint(s.c, 20, "transparent") }}>
            <Text size="xsmall" weight="plus" className="truncate uppercase tracking-wide" style={{ color: `color-mix(in srgb, ${s.c} 85%, var(--fg-base))` }}>
              {s.label}
            </Text>
            <div className="tabular mt-1 text-[24px] font-semibold">{s.value}</div>
            <Text size="xsmall" className="text-ui-fg-subtle truncate">
              {s.note}
            </Text>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <Card className="flex flex-col self-stretch">
          <div className="flex items-center justify-between px-4 pb-2 pt-4">
            <Text weight="plus" className="text-chip-primary">
              Graph Indicators
            </Text>
            <span className="tabular bg-ui-bg-component text-ui-fg-subtle rounded-full px-2 py-0.5 text-xs">{program.cascades.length}</span>
          </div>
          <div className="flex flex-col gap-2 px-3">
            {program.cascades.map((c, i) => {
              const color = CAT_COLORS[i % CAT_COLORS.length]!
              const on = i === cat
              return (
                <button
                  key={c.name}
                  type="button"
                  aria-pressed={on}
                  onClick={() => pickCategory(i)}
                  className="flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2.5 text-left outline-none focus-visible:shadow-borders-interactive-with-focus"
                  style={{ background: tint(color, on ? 11 : 4), borderColor: tint(color, on ? 32 : 12, "transparent") }}
                >
                  <span className="size-2 shrink-0 rounded-full" style={{ background: color }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium" style={{ color: on ? `color-mix(in srgb, ${color} 80%, var(--fg-base))` : undefined }}>
                      {c.name}
                    </span>
                    <span className="text-ui-fg-muted block truncate text-[11px]">
                      {c.stages.length} stages · from {c.stages[0]!.name.replace(/^Total /, "")}
                    </span>
                  </span>
                  <span className="tabular bg-ui-bg-base text-ui-fg-subtle rounded-md px-1.5 text-xs">{c.stages.length}</span>
                </button>
              )
            })}
          </div>
          <div className="border-ui-border-base mx-4 mt-auto border-t pb-4 pt-4">
            <Text size="xsmall" weight="plus" className="text-ui-fg-muted uppercase tracking-wider">
              Stage vs target
            </Text>
            <ul className="text-ui-fg-subtle mt-2 flex flex-col gap-1.5 text-xs">
              <li className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: tint(STATUS_COLORS.ok, 62) }} />On track · 90% and above</li>
              <li className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: tint(STATUS_COLORS.mid, 62) }} />Needs attention · 70–89%</li>
              <li className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: tint(STATUS_COLORS.low, 62) }} />Critical · below 70%</li>
            </ul>
            <Text size="xsmall" className="text-ui-fg-muted mt-3">
              Click a stage to show its drop-off in the table. Click it again to drill down by geography.
            </Text>
          </div>
        </Card>

        <Card className="min-w-0 px-5 py-4">
          <Text size="xsmall" weight="plus" className="text-chip-primary uppercase tracking-wider">
            {program.label}
          </Text>
          <Text weight="plus" className="text-[16px]">
            {cascade.name}
          </Text>
          <div className={clx("mt-4 grid gap-6", compare === "cascade" && other && "xl:grid-cols-2")}>
            <Funnel
              stages={stages}
              interactive
              selected={selected}
              tableStage={tableStage}
              previous={compare === "period" ? breakdown.data?.previous : undefined}
              previousLabel={["Last month", "Month before", "Previous quarter", "Previous 6 months", "Last year"][period]}
              onPick={pickStage}
            />
            {compare === "cascade" && other && (
              <div>
                <Text size="small" weight="plus" className="text-ui-fg-subtle mb-2">
                  Compared with · {other.name}
                </Text>
                <Funnel stages={other.stages} />
              </div>
            )}
          </div>
        </Card>
      </div>

      {drill !== null ? (
        <CascadeDrill
          state={state}
          stageIndex={drill}
          stage={stages[drill]!}
          stageVs={drill ? Math.round((vals[drill]! / vals[drill - 1]!) * 100) : 100}
          onClose={() => setDrill(null)}
        />
      ) : (
        <DropOffTable
          program={program}
          stages={stages}
          tableStage={tableStage}
          big={big}
          onStage={(i) => setSelected(i)}
          query={breakdown}
          cascadeName={cascade.name}
          stateKey={state}
        />
      )}
    </div>
  )
}

function Funnel({
  stages,
  interactive = false,
  selected,
  tableStage,
  previous,
  previousLabel,
  onPick,
}: {
  stages: Stage[]
  interactive?: boolean
  selected?: number
  tableStage?: number
  previous?: number[]
  previousLabel?: string
  onPick?: (i: number) => void
}) {
  const vals = stages.map((s) => s.value)
  const big = biggestDrop(vals)
  const top = vals[0]!
  return (
    <ol className="flex flex-col items-center">
      {stages.map((s, i) => {
        const prev = i ? vals[i - 1]! : s.value
        const vs = Math.round((s.value / prev) * 100)
        const tone = stageTone(vs)
        const on = interactive && i === selected
        const inTable = interactive && i === tableStage
        const biggest = i > 0 && i === big
        const width = stages.length > 1 ? 100 - i * (42 / (stages.length - 1)) : 100
        const pv = previous?.[i]
        const delta = pv ? ((s.value - pv) / pv) * 100 : 0
        const body = (
          <>
            <span
              className="tabular flex size-6 shrink-0 items-center justify-center rounded-md text-xs font-semibold"
              style={{ background: tint(STATUS_COLORS[tone], 18), color: STATUS_INK[tone] }}
            >
              {i + 1}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] font-medium">{s.name}</span>
                <span className="rounded-full px-2 py-px text-[10.5px] font-semibold" style={{ background: tint(STATUS_COLORS[tone], 20), color: STATUS_INK[tone] }}>
                  {vs}% vs target
                </span>
              </span>
              <span className="mt-1.5 block">
                <ProgressBar value={(s.value / top) * 100} color={tint(STATUS_COLORS[tone], 62)} track="var(--bg-component)" height={6} />
              </span>
              {pv !== undefined && (
                <span className="mt-1 block">
                  <ProgressBar value={(pv / top) * 100} color="var(--fg-muted)" track="transparent" height={3} />
                </span>
              )}
              <span className="text-ui-fg-muted mt-1 block text-[11px]">
                {((s.value / top) * 100).toFixed(1)}% of {stages[0]!.name.replace(/^Total /, "").toLowerCase()}
                {pv !== undefined && (
                  <>
                    {" · "}
                    {previousLabel}: {formatShort(pv)}{" "}
                    <span style={{ color: delta >= 0 ? STATUS_INK.ok : STATUS_INK.low }}>
                      ({delta >= 0 ? "+" : ""}
                      {delta.toFixed(1)}%)
                    </span>
                  </>
                )}
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className="tabular block text-[17px] font-semibold">{formatShort(s.value)}</span>
              <span className="text-ui-fg-muted tabular block text-[11px]">Target {formatShort(prev)}</span>
            </span>
          </>
        )
        const rowClass = clx(
          "flex min-w-[280px] items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-[background,box-shadow,border-color]",
          interactive && "cursor-pointer hover:bg-ui-bg-base-hover outline-none focus-visible:shadow-borders-interactive-with-focus",
        )
        const rowStyle = {
          width: `${width}%`,
          background: on ? "color-mix(in srgb, var(--chip-primary) 5%, var(--bg-base))" : "var(--bg-base)",
          borderColor: on ? "color-mix(in srgb, var(--chip-primary) 45%, transparent)" : biggest ? tint(STATUS_COLORS.low, 30, "transparent") : "var(--border-base)",
          boxShadow: on ? "0 0 0 3px color-mix(in srgb, var(--chip-primary) 12%, transparent)" : undefined,
        }
        return (
          <li key={s.name} className="flex w-full flex-col items-center">
            {i > 0 && (
              <div className="flex flex-col items-center py-1" aria-hidden={!interactive}>
                <span
                  className="h-2.5 w-px"
                  style={{ background: inTable ? "var(--chip-primary)" : biggest ? tint(STATUS_COLORS.low, 45) : "var(--border-base)" }}
                />
                <span
                  className="tabular flex items-center gap-1 text-[11px]"
                  style={{ color: inTable ? "var(--chip-primary)" : biggest ? STATUS_INK.low : "var(--fg-muted)", fontWeight: inTable || biggest ? 600 : 500 }}
                >
                  <ArrowDownMini className="size-3.5" />
                  {formatInt(prev - s.value)} lost · {pct1(dropOf(vals, i))} drop
                  {inTable && <span className="bg-chip-primary-50 text-chip-primary ml-1 rounded px-1.5 py-px text-[10px] uppercase">Shown in table</span>}
                  {biggest && <span className="ml-1 rounded px-1.5 py-px text-[10px] uppercase" style={{ background: tint(STATUS_COLORS.low, 12, "transparent"), color: STATUS_INK.low }}>Biggest drop</span>}
                </span>
                <span className="h-2.5 w-px" style={{ background: inTable ? "var(--chip-primary)" : "var(--border-base)" }} />
              </div>
            )}
            {interactive ? (
              <button
                type="button"
                className={rowClass}
                style={rowStyle}
                onClick={() => onPick?.(i)}
                aria-pressed={on}
                aria-label={`Stage ${i + 1}: ${s.name}${on ? " (selected — press again to drill down)" : ""}`}
              >
                {body}
              </button>
            ) : (
              <div className={rowClass} style={rowStyle}>
                {body}
              </div>
            )}
          </li>
        )
      })}
    </ol>
  )
}

function DropOffTable({
  program,
  stages,
  tableStage,
  big,
  onStage,
  query,
  cascadeName,
  stateKey,
}: {
  program: Program
  stages: Stage[]
  tableStage: number
  big: number
  onStage: (i: number) => void
  query: ReturnType<typeof useCascade>
  cascadeName: string
  stateKey: string
}) {
  const navigate = useNavigate()
  const [q, setQ] = useState("")
  const [status, setStatus] = useState<"all" | ConversionStatus>("all")
  const [sort, setSort] = useState<Sort>("low")
  const [open, setOpen] = useState<string | null>(null)
  const [district, setDistrict] = useState<string | null>(null)
  const geo = useGeo(stateKey)
  const { data, error, refetch, isPlaceholderData } = query
  const from = stages[tableStage - 1]!
  const to = stages[tableStage]!

  const filtered = useMemo(() => {
    if (!data) return { rows: [], counts: { all: 0, low: 0, mid: 0, ok: 0 } }
    const needle = q.trim().toLowerCase()
    const base = data.districts
      .filter((d) => !district || d.id === district)
      .filter((d) => !needle || d.name.toLowerCase().includes(needle) || d.blocks.some((b) => b.name.toLowerCase().includes(needle)))
    const counts = { all: base.length, low: 0, mid: 0, ok: 0 }
    base.forEach((d) => counts[d.status]++)
    const sorters: Record<Sort, (a: (typeof base)[number], b: (typeof base)[number]) => number> = {
      low: (a, b) => a.pct - b.pct,
      high: (a, b) => b.pct - a.pct,
      lost: (a, b) => b.entered - b.converted - (a.entered - a.converted),
      az: (a, b) => a.name.localeCompare(b.name),
    }
    const rows = base.filter((d) => status === "all" || d.status === status).sort(sorters[sort])
    return { rows, counts }
  }, [data, q, status, sort, district])

  const act = (name: string, level: "District" | "Block", pct: number) =>
    navigate(`../action?${new URLSearchParams({ name, level, value: `${pct}%`, indicator: `${from.name} → ${to.name}` })}`)

  const totalDistricts = data?.districts.length ?? 0
  const districtName = district ? geo.data?.divisions.flatMap((v) => v.districts).find((d) => d.id === district)?.name : null

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pb-3 pt-4">
        <div>
          <Text weight="plus" className="text-[15px]">
            Drop-off by District
          </Text>
          <Text size="xsmall" className="text-ui-fg-subtle">
            Stage {tableStage} → {tableStage + 1} · {from.name} → {to.name}
          </Text>
        </div>
        <span className="rounded-full px-2.5 py-1 text-xs font-medium" style={{ background: tint(STATUS_COLORS.low, 10, "transparent"), color: STATUS_INK.low }}>
          {pct1(1 - to.value / from.value)} overall drop
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2 px-5">
        <Text size="xsmall" className="text-ui-fg-muted mr-1">
          Transition
        </Text>
        {stages.slice(1).map((_, k) => {
          const i = k + 1
          const on = i === tableStage
          return (
            <Tooltip key={i} content={`${stages[i - 1]!.name} → ${stages[i]!.name}`}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onStage(i)}
                className="tabular h-7 rounded-md border px-2.5 text-xs font-semibold outline-none focus-visible:shadow-borders-interactive-with-focus"
                style={
                  on
                    ? { borderColor: "color-mix(in srgb, var(--chip-primary) 40%, transparent)", background: "var(--chip-primary-50)", color: "var(--chip-primary)" }
                    : i === big
                      ? { borderColor: tint(STATUS_COLORS.low, 25, "transparent"), background: tint(STATUS_COLORS.low, 6), color: STATUS_INK.low }
                      : { borderColor: "var(--border-base)", color: "var(--fg-subtle)" }
                }
              >
                {i} → {i + 1}
              </button>
            </Tooltip>
          )
        })}
      </div>

      <div className="grid grid-cols-3 gap-3 px-5 pt-4">
        {[
          { label: `Entered · ${from.name}`, value: formatInt(from.value) },
          { label: `Converted · ${to.name}`, value: formatInt(to.value) },
          { label: "Lost", value: formatInt(from.value - to.value), bad: true },
        ].map((m) => (
          <div key={m.label} className="bg-ui-bg-subtle rounded-lg px-3 py-2">
            <Text size="xsmall" className="text-ui-fg-muted truncate">
              {m.label}
            </Text>
            <div className={clx("tabular text-[16px] font-semibold", m.bad && "text-chip-error")}>{m.value}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 px-5 pt-4">
        <div className="relative w-full max-w-[240px]">
          <Input size="small" type="search" placeholder="Search district or block" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search district or block" />
        </div>
        {STATUS_CHIPS.map((c) => {
          const on = status === c.value
          return (
            <button
              key={c.value}
              type="button"
              aria-pressed={on}
              onClick={() => setStatus(c.value)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium outline-none focus-visible:shadow-borders-interactive-with-focus"
              style={
                on
                  ? { borderColor: tint(c.value === "all" ? "var(--chip-primary)" : c.color, 40, "transparent"), background: tint(c.value === "all" ? "var(--chip-primary)" : c.color, 12) }
                  : { borderColor: "var(--border-base)", color: "var(--fg-subtle)" }
              }
            >
              <span className="size-2 rounded-full" style={{ background: c.color }} />
              {c.label}
              <span className="tabular opacity-70">{filtered.counts[c.value]}</span>
            </button>
          )
        })}
        <div className="ml-auto flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenu.Trigger asChild>
              <Button variant="secondary" size="small">
                {districtName ?? "All districts"}
                <ChevronDown className="text-ui-fg-muted" />
              </Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Content align="end" className="max-h-80 overflow-y-auto">
              <DropdownMenu.Item onClick={() => setDistrict(null)}>All districts</DropdownMenu.Item>
              {geo.data?.divisions.flatMap((v) => v.districts).map((d) => (
                <DropdownMenu.Item key={d.id} onClick={() => setDistrict(d.id)} className={clx(d.id === district && "text-chip-primary font-medium")}>
                  {d.name}
                </DropdownMenu.Item>
              ))}
            </DropdownMenu.Content>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenu.Trigger asChild>
              <Button variant="secondary" size="small">
                {SORTS.find((s) => s.value === sort)!.label}
                <ChevronDown className="text-ui-fg-muted" />
              </Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Content align="end">
              {SORTS.map((s) => (
                <DropdownMenu.Item key={s.value} onClick={() => setSort(s.value)} className={clx(s.value === sort && "text-chip-primary font-medium")}>
                  {s.label}
                </DropdownMenu.Item>
              ))}
            </DropdownMenu.Content>
          </DropdownMenu>
          <Button variant="secondary" size="small" disabled={!data} onClick={() => data && exportCsv(data, filtered.rows, stages, tableStage, program.label, cascadeName)}>
            <ArrowDownTray />
            Export
          </Button>
        </div>
      </div>

      <div className={clx("mt-3 transition-opacity", isPlaceholderData && "opacity-60")}>
        {error && !data ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : !data ? (
          <div className="flex flex-col gap-2 px-5 pb-5">{Array.from({ length: 6 }, (_, i) => <SkeletonBlock key={i} className="h-12" />)}</div>
        ) : filtered.rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10">
            <MagnifyingGlass className="text-ui-fg-muted" />
            <Text size="small">No districts match these filters</Text>
            <Button size="small" variant="secondary" onClick={() => { setQ(""); setStatus("all"); setDistrict(null) }}>
              <XMark /> Clear filters
            </Button>
          </div>
        ) : (
          <ul className="px-3 pb-2">
            <li className="text-ui-fg-muted grid grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,0.8fr))_minmax(0,1.2fr)_40px] gap-3 px-3 pb-2 text-[11px] font-medium uppercase tracking-wide">
              <span>District · {SORTS.find((s) => s.value === sort)!.label.toLowerCase()}</span>
              <span className="text-right">Entered</span>
              <span className="text-right">Converted</span>
              <span className="text-right">Lost</span>
              <span>Conversion</span>
              <span />
            </li>
            {filtered.rows.map((d) => {
              const isOpen = open === d.id
              return (
                <li
                  key={d.id}
                  className="my-0.5 rounded-xl"
                  style={isOpen ? { background: "color-mix(in srgb, var(--chip-primary) 5%, var(--bg-base))", boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--chip-primary) 20%, transparent)" } : { boxShadow: "inset 0 -1px 0 var(--border-base)" }}
                >
                  <div className="grid grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,0.8fr))_minmax(0,1.2fr)_40px] items-center gap-3 px-3 py-2.5">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpen(isOpen ? null : d.id)}
                      className="flex min-w-0 items-center gap-2 rounded text-left outline-none focus-visible:shadow-borders-interactive-with-focus"
                    >
                      <span className={clx("flex size-6 shrink-0 items-center justify-center rounded-md", isOpen ? "bg-chip-primary text-white" : "bg-ui-bg-component text-ui-fg-muted")}>
                        <ChevronRightMini className={clx("transition-transform", isOpen && "rotate-90")} />
                      </span>
                      <span className="min-w-0">
                        <span className={clx("block truncate text-[13px] font-medium", isOpen && "text-chip-primary")}>{d.name}</span>
                        <span className="text-ui-fg-muted block text-[11px]">{d.blocks.length} blocks</span>
                      </span>
                    </button>
                    <span className="tabular text-right text-[13px]">{formatInt(d.entered)}</span>
                    <span className="tabular text-right text-[13px]">{formatInt(d.converted)}</span>
                    <span className="tabular text-chip-error text-right text-[13px]">{formatInt(d.entered - d.converted)}</span>
                    <span className="flex items-center gap-2">
                      <span className="flex-1">
                        <ProgressBar value={d.pct} color={tint(STATUS_COLORS[d.status], 60)} track="var(--bg-component)" height={6} />
                      </span>
                      <span className="tabular w-10 rounded-full px-1.5 text-center text-xs font-semibold" style={{ background: tint(STATUS_COLORS[d.status], 14, "transparent"), color: STATUS_INK[d.status] }}>
                        {d.pct}%
                      </span>
                    </span>
                    <ActionButton label={`Initiate action for ${d.name}`} onClick={() => act(d.name, "District", d.pct)} />
                  </div>
                  {isOpen && (
                    <ul className="px-3 pb-3">
                      {d.blocks.map((b) => (
                        <li key={b.name} className="grid grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,0.8fr))_minmax(0,1.2fr)_40px] items-center gap-3 rounded-lg py-1.5 pl-11 pr-0 text-[12.5px]">
                          <span className="text-ui-fg-subtle truncate">{b.name}</span>
                          <span className="tabular text-right">{formatInt(b.entered)}</span>
                          <span className="tabular text-right">{formatInt(b.converted)}</span>
                          <span className="tabular text-chip-error text-right">{formatInt(b.entered - b.converted)}</span>
                          <span className="flex items-center gap-2">
                            <span className="flex-1">
                              <ProgressBar value={b.pct} color={tint(STATUS_COLORS[b.status], 60)} track="var(--bg-component)" height={4} />
                            </span>
                            <span className="tabular w-10 text-center text-xs" style={{ color: STATUS_INK[b.status] }}>
                              {b.pct}%
                            </span>
                          </span>
                          <ActionButton label={`Initiate action for ${b.name}`} onClick={() => act(b.name, "Block", b.pct)} />
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
      {data && (
        <Text size="xsmall" className="text-ui-fg-subtle px-5 pb-4">
          Showing {filtered.rows.length} of {totalDistricts} districts
        </Text>
      )}
    </Card>
  )
}

function ActionButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Tooltip content={label}>
      <IconButton size="small" variant="transparent" aria-label={label} onClick={onClick}>
        <Target className="text-chip-primary" />
      </IconButton>
    </Tooltip>
  )
}

function exportCsv(
  data: CascadeBreakdown,
  rows: CascadeBreakdown["districts"],
  stages: Stage[],
  tableStage: number,
  programLabel: string,
  cascadeName: string,
) {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`
  const lines = [["District", "Block", stages[tableStage - 1]!.name, stages[tableStage]!.name, "Conversion %", "Lost"].map(esc).join(",")]
  for (const d of rows) {
    lines.push([d.name, "", d.entered, d.converted, d.pct, d.entered - d.converted].map(esc).join(","))
    for (const b of d.blocks) lines.push([d.name, b.name, b.entered, b.converted, b.pct, b.entered - b.converted].map(esc).join(","))
  }
  const a = document.createElement("a")
  a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }))
  a.download = `${programLabel} ${cascadeName} stage ${data.stage + 1}.csv`.replace(/\s+/g, "_")
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
