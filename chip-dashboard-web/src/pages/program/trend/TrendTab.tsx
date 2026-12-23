import { ArrowDownTray, ArrowsPointingOut, ArrowsReduceDiagonal, Calendar, ChevronDown } from "@medusajs/icons"
import { Checkbox, Label, Popover, Text, Tooltip, clx, toast } from "@medusajs/ui"
import { DropdownMenu, Button, IconButton, Input } from "@/components/controls"
import { useEffect, useMemo, useState } from "react"
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis, type LabelProps } from "recharts"
import { useIsSampleData } from "@/components/SampleDataNotice"
import { Card, ErrorState, Segmented, SkeletonBlock } from "@/components/ui"
import { useGeo, useMeta, useTrend } from "@/lib/api"
import { formatAxis, formatInt, formatLongDate, formatTick, formatTipDate, parseDay, toDay } from "@/lib/format"
import type { TrendData, TrendGeo, TrendRange } from "@/lib/types"
import { useProgramCtx } from "../ProgramLayout"

const PALETTE = ["var(--tag-blue-icon)", "var(--tag-purple-icon)", "var(--tag-orange-icon)"]
const SOLO_COLOR = "var(--tag-red-icon)"
const CAP = 3
const RANGES: { value: TrendRange; label: string }[] = [
  { value: "30d", label: "30 days" },
  { value: "12w", label: "12 weeks" },
  { value: "12m", label: "12 months" },
  { value: "custom", label: "Custom" },
]
const LEVELS = [
  { key: "division", label: "Division", all: "All divisions" },
  { key: "district", label: "District", all: "All districts" },
  { key: "block", label: "Taluk", all: "All taluks" },
  { key: "sector", label: "Sector", all: "All sectors" },
] as const

export function TrendTab() {
  const { state, program } = useProgramCtx()
  const { data: meta } = useMeta()
  const geoQ = useGeo(state)
  const asOf = meta?.asOf ?? "2026-08-03"
  const indicators = program.trendIndicators
  const soloKey = indicators.find((m) => m.solo)?.key

  const [slots, setSlots] = useState<string[]>(() => [indicators[0]!.key])
  const [range, setRange] = useState<TrendRange>(program.defaultRange)
  const [custom, setCustom] = useState(() => ({ from: toDay(new Date(parseDay(asOf).getTime() - 29 * 864e5)), to: asOf }))
  const [draftGeo, setDraftGeo] = useState<TrendGeo>({})
  const [geo, setGeo] = useState<TrendGeo>({})
  const [fullscreen, setFullscreen] = useState(false)

  // Reset when switching programmes (the tab component is reused).
  useEffect(() => {
    setSlots([indicators[0]!.key])
    setRange(program.defaultRange)
  }, [program.key, indicators, program.defaultRange])

  useEffect(() => {
    if (!fullscreen) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFullscreen(false)
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [fullscreen])

  const { data, error, refetch, isPlaceholderData } = useTrend(state, program.key, range, geo, custom)

  const toggle = (key: string) => {
    if (key === soloKey) {
      if (!slots.includes(key)) setSlots([key])
      return
    }
    if (soloKey && slots.includes(soloKey)) return setSlots([key])
    if (slots.includes(key)) {
      if (slots.length > 1) setSlots(slots.filter((k) => k !== key))
      return
    }
    if (slots.length < CAP) setSlots([...slots, key])
  }
  const colorOf = (key: string) => (key === soloKey ? SOLO_COLOR : PALETTE[slots.indexOf(key) % PALETTE.length]!)

  const filters = geoQ.data?.trendFilters
  const optionsFor = (level: (typeof LEVELS)[number]["key"], g: TrendGeo): string[] => {
    if (!filters) return []
    if (level === "division") return filters.divisions
    if (level === "district") return g.division ? filters.districts[g.division] ?? [] : []
    if (level === "block") return g.district ? filters.blocks[g.district] ?? [] : []
    return g.block ? filters.sectors[g.block] ?? [] : []
  }
  const pickGeo = (level: (typeof LEVELS)[number]["key"], value: string | undefined) => {
    const order = LEVELS.map((l) => l.key)
    const next: TrendGeo = { ...draftGeo, [level]: value }
    for (const l of order.slice(order.indexOf(level) + 1)) next[l] = undefined
    setDraftGeo(next)
  }
  const same = (a: TrendGeo, b: TrendGeo) => LEVELS.every((l) => (a[l.key] ?? "") === (b[l.key] ?? ""))
  const dirty = !same(draftGeo, geo)
  const resettable = dirty || LEVELS.some((l) => !!geo[l.key])
  const stateName = meta?.states.find((s) => s.key === state)?.name ?? ""

  const chart = (
    <TrendChart
      data={data}
      slots={slots}
      colorOf={colorOf}
      names={Object.fromEntries(indicators.map((m) => [m.key, m.name]))}
      height={fullscreen ? "calc(100vh - 160px)" : 384}
      dim={isPlaceholderData}
    />
  )

  return (
    <div className="flex flex-col gap-3">
      <Card className="flex flex-wrap items-end gap-2 px-3 py-3">
        <div className="px-1">
          <Text size="xsmall" className="text-ui-fg-muted uppercase tracking-wide">
            State
          </Text>
          <Text size="small" weight="plus">
            {stateName}
          </Text>
        </div>
        {LEVELS.map((l, i) => {
          const parentKey = i ? LEVELS[i - 1]!.key : null
          const locked = parentKey !== null && !draftGeo[parentKey]
          const opts = optionsFor(l.key, draftGeo)
          return (
            <DropdownMenu key={l.key}>
              <DropdownMenu.Trigger asChild disabled={locked || opts.length === 0}>
                <button
                  type="button"
                  className={clx(
                    "flex min-w-[150px] flex-1 flex-col rounded-md border px-2.5 py-1.5 text-left outline-none focus-visible:shadow-borders-interactive-with-focus",
                    locked || opts.length === 0 ? "bg-ui-bg-subtle border-ui-border-base cursor-not-allowed" : "bg-ui-bg-base border-ui-border-base hover:border-ui-border-strong",
                  )}
                  title={locked ? "Select a parent level first" : `Change ${l.label.toLowerCase()}`}
                >
                  <span className="text-ui-fg-muted text-[10px] uppercase tracking-wide">{l.label}</span>
                  <span className={clx("flex items-center justify-between gap-2 text-[13px]", locked ? "text-ui-fg-muted" : "font-medium")}>
                    {draftGeo[l.key] ?? l.all}
                    <ChevronDown className="text-ui-fg-muted" />
                  </span>
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Content align="start" className="max-h-80 overflow-y-auto">
                <DropdownMenu.Item onClick={() => pickGeo(l.key, undefined)}>{l.all}</DropdownMenu.Item>
                {opts.map((o) => (
                  <DropdownMenu.Item key={o} onClick={() => pickGeo(l.key, o)} className={clx(draftGeo[l.key] === o && "text-ui-fg-interactive font-medium")}>
                    {o}
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Content>
            </DropdownMenu>
          )
        })}
        <div className="ml-auto flex gap-2">
          <Button size="small" disabled={!dirty} onClick={() => setGeo(draftGeo)}>
            Apply
          </Button>
          <Button
            size="small"
            variant="secondary"
            disabled={!resettable}
            onClick={() => {
              setDraftGeo({})
              setGeo({})
            }}
          >
            Reset
          </Button>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[280px_minmax(0,1fr)]">
        <Card className="self-start px-3 pb-3 pt-3">
          <div className="mb-3 flex items-center justify-between px-1">
            <Text weight="plus">Graph indicators</Text>
            <span className={clx("tabular rounded-md px-2 py-0.5 text-[11px] font-medium", slots.length >= CAP ? "bg-ui-bg-highlight text-ui-fg-interactive" : "bg-ui-bg-component text-ui-fg-subtle")}>
              {slots.length} of {CAP} selected
            </span>
          </div>
          <ul className="flex flex-col gap-2">
            {indicators.map((m) => {
              const on = slots.includes(m.key)
              const soloOn = !!soloKey && slots.includes(soloKey)
              const locked = !on && !m.solo && !soloOn && slots.length >= CAP
              const c = on ? colorOf(m.key) : undefined
              const s = data?.summaries[m.key]
              return (
                <li key={m.key}>
                  <label
                    className={clx("block rounded-xl border px-3 py-2.5 transition-colors", locked ? "cursor-not-allowed opacity-60" : "cursor-pointer")}
                    style={on ? { borderColor: `color-mix(in srgb, ${c} 34%, transparent)`, background: `color-mix(in srgb, ${c} 6%, var(--bg-base))` } : { borderColor: "var(--border-base)", background: "var(--bg-subtle)" }}
                    title={on ? (m.solo ? `${m.name} is shown on its own` : `Hide ${m.name}`) : locked ? "Deselect an indicator to add this one" : `Add ${m.name}`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Checkbox checked={on} disabled={locked} onCheckedChange={() => toggle(m.key)} aria-label={m.name} />
                      <span className={clx("flex-1 text-[13px]", on ? "font-medium" : "text-ui-fg-subtle")}>{m.name}</span>
                      {on && <span className="h-0.5 w-4 rounded" style={{ background: c }} />}
                    </span>
                    {on && s && (
                      <span className="mt-2 grid grid-cols-[1fr_auto] gap-x-2 gap-y-0.5 text-[11.5px]">
                        <span className="text-ui-fg-subtle">Last 30 days</span>
                        <span className="tabular font-semibold">{formatInt(s.last30)}</span>
                        <span className="text-ui-fg-subtle">Cumulative</span>
                        <span className="tabular text-ui-fg-subtle">{formatInt(s.cumulative)}</span>
                      </span>
                    )}
                  </label>
                </li>
              )
            })}
          </ul>
        </Card>

        <Card className={clx("min-w-0 px-3 pb-3 pt-3", fullscreen && "fixed inset-4 z-50 shadow-elevation-modal")}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Segmented label="Time range" size="small" options={RANGES.filter((r) => r.value !== "custom")} value={range === "custom" ? ("" as TrendRange) : range} onChange={setRange} />
              <CustomRange asOf={asOf} value={custom} active={range === "custom"} onApply={(v) => { setCustom(v); setRange("custom") }} />
            </div>
            <div className="flex items-center gap-2">
              <DownloadMenu data={data} slots={slots} names={Object.fromEntries(indicators.map((m) => [m.key, m.name]))} label={program.label} />
              <Tooltip content={fullscreen ? "Exit full screen" : "Expand to full screen"}>
                <IconButton size="small" onClick={() => setFullscreen(!fullscreen)} aria-label={fullscreen ? "Exit full screen" : "Expand to full screen"}>
                  {fullscreen ? <ArrowsReduceDiagonal /> : <ArrowsPointingOut />}
                </IconButton>
              </Tooltip>
            </div>
          </div>
          {error && !data ? <ErrorState error={error} onRetry={() => refetch()} /> : !data ? <SkeletonBlock className="h-[384px]" /> : chart}
        </Card>
      </div>
      {fullscreen && <div className="fixed inset-0 z-40 bg-black/30" onClick={() => setFullscreen(false)} aria-hidden />}
    </div>
  )
}

function TrendChart({
  data,
  slots,
  colorOf,
  names,
  height,
  dim,
}: {
  data: TrendData | undefined
  slots: string[]
  colorOf: (k: string) => string
  names: Record<string, string>
  height: number | string
  dim: boolean
}) {
  const rows = useMemo(
    () => (data ? data.dates.map((d, i) => ({ date: d, ...Object.fromEntries(slots.map((k) => [k, data.series[k]?.[i] ?? null])) })) : []),
    [data, slots],
  )
  if (!data) return null
  const values = slots.flatMap((k) => data.series[k] ?? [])
  const min = Math.min(...values)
  const max = Math.max(...values)
  // Same rule as the prototype: switch to a log scale when series differ by 12×.
  const log = min > 0 && max / min >= 12
  return (
    <div className={clx("transition-opacity", dim && "opacity-40")} style={{ height }}>
      <ResponsiveContainer>
        <LineChart data={rows} margin={{ top: 12, right: 56, left: 4, bottom: 4 }}>
          <CartesianGrid vertical={false} stroke="var(--border-base)" />
          <XAxis dataKey="date" tickFormatter={(d) => formatTick(d, data.granularity)} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--fg-muted)" }} minTickGap={24} />
          <YAxis
            scale={log ? "log" : "linear"}
            domain={log ? ["auto", "auto"] : [0, "auto"]}
            allowDataOverflow={false}
            tickFormatter={formatAxis}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: "var(--fg-muted)" }}
            width={44}
          />
          <ChartTooltip
            contentStyle={{ background: "var(--bg-base)", border: "1px solid var(--border-base)", borderRadius: 10, fontSize: 12 }}
            labelStyle={{ color: "var(--fg-subtle)" }}
            labelFormatter={(d) => formatTipDate(String(d), data.granularity)}
            formatter={(v, k) => [formatInt(Number(v)), names[String(k)] ?? String(k)]}
          />
          {slots.map((k) => (
            <Line
              key={k}
              type="monotone"
              dataKey={k}
              stroke={colorOf(k)}
              strokeWidth={2.2}
              dot={false}
              activeDot={{ r: 4 }}
              isAnimationActive={false}
              label={(p: LabelProps & { index?: number }) =>
                p.index === rows.length - 1 ? (
                  <g key={`end-${k}`}>
                    <rect x={Number(p.x) + 6} y={Number(p.y) - 10} rx={5} width={50} height={20} fill="var(--bg-base)" stroke={colorOf(k)} strokeOpacity={0.35} />
                    <text x={Number(p.x) + 31} y={Number(p.y) + 4} textAnchor="middle" fontSize={11} fontWeight={600} fill={colorOf(k)}>
                      {formatAxis(Number(p.value))}
                    </text>
                  </g>
                ) : (
                  <g key={`l-${k}-${p.index}`} />
                )
              }
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

function CustomRange({ asOf, value, active, onApply }: { asOf: string; value: { from: string; to: string }; active: boolean; onApply: (v: { from: string; to: string }) => void }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(value)
  const days = (a: string, b: string) => Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 864e5) + 1
  const valid = draft.from && draft.to && draft.from <= draft.to && draft.to <= asOf && days(draft.from, draft.to) <= 3 * 366
  const preset = (n: number) => setDraft({ from: toDay(new Date(parseDay(asOf).getTime() - (n - 1) * 864e5)), to: asOf })
  const fy = (start: number) => {
    const end = `${start + 1}-03-31`
    return { from: `${start}-04-01`, to: end > asOf ? asOf : end }
  }
  const fyStart = Number(asOf.slice(0, 4)) - (Number(asOf.slice(5, 7)) >= 4 ? 0 : 1)

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) setDraft(value) }}>
      <Popover.Trigger asChild>
        <Button size="small" variant={active ? "primary" : "secondary"}>
          <Calendar />
          {active ? `${formatLongDate(value.from)} – ${formatLongDate(value.to)}` : "Custom"}
        </Button>
      </Popover.Trigger>
      <Popover.Content align="start" className="w-[340px] p-3">
        <Text size="small" weight="plus">
          Custom range
        </Text>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {[7, 14, 30, 90].map((n) => (
            <Button key={n} size="small" variant="secondary" onClick={() => preset(n)}>
              Last {n} days
            </Button>
          ))}
          {[fyStart, fyStart - 1].map((s) => (
            <Button key={s} size="small" variant="secondary" onClick={() => setDraft(fy(s))}>
              FY {s}–{String((s + 1) % 100).padStart(2, "0")}
            </Button>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div>
            <Label size="xsmall" htmlFor="trend-from" className="text-ui-fg-subtle">From</Label>
            <Input id="trend-from" size="small" type="date" max={asOf} value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} className="mt-1" />
          </div>
          <div>
            <Label size="xsmall" htmlFor="trend-to" className="text-ui-fg-subtle">To</Label>
            <Input id="trend-to" size="small" type="date" max={asOf} value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} className="mt-1" />
          </div>
        </div>
        <Text size="xsmall" className={clx("mt-2", valid ? "text-ui-fg-subtle" : "text-ui-fg-error")}>
          {valid ? `${days(draft.from, draft.to)} days selected` : `Pick a range ending on or before ${formatLongDate(asOf)}, up to 3 years`}
        </Text>
        <div className="mt-3 flex justify-end gap-2">
          <Button size="small" variant="secondary" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button size="small" disabled={!valid} onClick={() => { onApply(draft); setOpen(false) }}>
            Apply
          </Button>
        </div>
      </Popover.Content>
    </Popover>
  )
}

function DownloadMenu({ data, slots, names, label }: { data: TrendData | undefined; slots: string[]; names: Record<string, string>; label: string }) {
  const sample = useIsSampleData()
  const csv = () => {
    if (!data) return
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`
    const lines = [["Date", ...slots.map((k) => names[k] ?? k)].map(esc).join(",")]
    data.dates.forEach((d, i) => lines.push([d, ...slots.map((k) => Math.round(data.series[k]?.[i] ?? 0))].map(esc).join(",")))
    const a = document.createElement("a")
    a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }))
    a.download = `${label} trend ${data.range}${sample ? " (sample data)" : ""}.csv`.replace(/\s+/g, "_")
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <DropdownMenu>
      <DropdownMenu.Trigger asChild>
        <Button size="small" disabled={!data}>
          <ArrowDownTray />
          Download
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Content align="end" className="min-w-[260px]">
        <DropdownMenu.Item onClick={csv}>
          <div>
            <div>Underlying data (CSV)</div>
            <div className="text-ui-fg-muted text-xs">One row per date, one column per indicator</div>
          </div>
        </DropdownMenu.Item>
        <DropdownMenu.Item onClick={() => toast.info("PNG export is coming in a later milestone")}>
          <div>
            <div>Chart image (PNG)</div>
            <div className="text-ui-fg-muted text-xs">What you see, at 2× resolution</div>
          </div>
        </DropdownMenu.Item>
        <DropdownMenu.Item onClick={() => toast.info("PDF export is coming in a later milestone")}>
          <div>
            <div>Report (PDF)</div>
            <div className="text-ui-fg-muted text-xs">Chart, totals and applied filters on one page</div>
          </div>
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu>
  )
}
