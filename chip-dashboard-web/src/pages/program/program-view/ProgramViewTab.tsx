import { ArrowDownTray, ChevronDown, ChevronLeftMini, ChevronRightMini, MapPin, Target, Users, ChartBar } from "@medusajs/icons"
import { Button, IconButton, Table, Text, Tooltip, clx, toast } from "@medusajs/ui"
import { useState } from "react"
import { useNavigate } from "react-router"
import { Card, ErrorState, ProgressBar, Segmented, SkeletonBlock, STATUS_COLORS, StatusTag, tint } from "@/components/ui"
import { useIndicator } from "@/lib/api"
import { formatInt, formatPct } from "@/lib/format"
import type { IndicatorData, Program } from "@/lib/types"
import { useProgramCtx } from "../ProgramLayout"

const GROUP_COLORS = ["#3768B5", "#3D8C40", "#E42D23", "#8A6D00", "#9333EA", "#C95F2A", "#056985"]
const STATUS_LABEL = { better: "Better", average: "Average", low: "Low" } as const
const PAGE = 15

export function ProgramViewTab() {
  const { state, program } = useProgramCtx()
  const [openGroup, setOpenGroup] = useState(0)
  const [index, setIndex] = useState(0)
  const [view, setView] = useState<"map" | "table">("table")
  const { data, error, refetch, isPending, isPlaceholderData } = useIndicator(state, program.key, index)
  const total = program.indicatorGroups.reduce((n, g) => n + g.items.length, 0)

  return (
    <div className="flex flex-col gap-4">
      {data ? <StatCards data={data} program={program} /> : <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <SkeletonBlock key={i} className="h-28" />)}</div>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <Card className="self-start">
          <div className="flex items-center justify-between px-4 pb-2 pt-4">
            <Text weight="plus" className="text-chip-primary">
              Indicators
            </Text>
            <span className="tabular bg-ui-bg-component text-ui-fg-subtle rounded-full px-2 py-0.5 text-xs">{total}</span>
          </div>
          <div className="flex flex-col gap-1 px-3 pb-3">
            {program.indicatorGroups.map((g, gi) => {
              const c = GROUP_COLORS[gi % GROUP_COLORS.length]!
              const open = openGroup === gi
              return (
                <div key={g.label}>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenGroup(open ? -1 : gi)}
                    className="flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2.5 text-left outline-none transition-colors focus-visible:shadow-borders-interactive-with-focus"
                    style={{ background: tint(c, open ? 12 : 6), borderColor: tint(c, open ? 26 : 14, "transparent") }}
                  >
                    <span className="size-2 shrink-0 rounded-full" style={{ background: c }} />
                    <span className="flex-1 text-[13px] font-medium" style={{ color: `color-mix(in srgb, ${c} 78%, var(--fg-base))` }}>
                      {g.label}
                    </span>
                    <span className="tabular text-ui-fg-subtle text-xs">{g.items.length}</span>
                    <ChevronDown className={clx("text-ui-fg-muted transition-transform", open && "rotate-180")} />
                  </button>
                  {open && (
                    <ul className="mt-1 flex flex-col" role="listbox" aria-label={g.label}>
                      {g.items.map((it) => {
                        const on = it.index === index
                        return (
                          <li key={it.index}>
                            <button
                              type="button"
                              role="option"
                              aria-selected={on}
                              onClick={() => setIndex(it.index)}
                              className="flex w-full items-center justify-between gap-2 rounded-md py-2 pl-6 pr-2.5 text-left text-[13px] outline-none transition-colors focus-visible:shadow-borders-interactive-with-focus"
                              style={
                                on
                                  ? { background: tint(c, 10), boxShadow: `inset 3px 0 0 ${c}`, color: `color-mix(in srgb, ${c} 80%, var(--fg-base))`, fontWeight: 500 }
                                  : { color: "var(--fg-subtle)" }
                              }
                            >
                              <span>{it.name}</span>
                              <span className="tabular text-xs opacity-80">{it.summary}</span>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
              )
            })}
          </div>
        </Card>

        <Card className="min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-3 px-5 pb-3 pt-4">
            <div>
              <Text size="xsmall" weight="plus" className="text-chip-primary uppercase tracking-wider">
                {data?.group ?? " "}
              </Text>
              <Text weight="plus" className="text-[17px]">
                {data?.name ?? "…"}
              </Text>
              <Text size="xsmall" className="text-ui-fg-muted mt-0.5 flex items-center gap-1">
                <MapPin className="size-3.5" /> All districts
              </Text>
            </div>
            <div className="flex items-center gap-2">
              <Segmented label="Display" options={[{ value: "map", label: "Map view" }, { value: "table", label: "Table view" }]} value={view} onChange={setView} />
              <Button size="small" onClick={() => data && downloadCsv(data, program)} disabled={!data}>
                <ArrowDownTray />
                Download
              </Button>
            </div>
          </div>
          <div className={clx("transition-opacity", isPlaceholderData && "opacity-60")}>
            {error && !data ? (
              <ErrorState error={error} onRetry={() => refetch()} />
            ) : isPending || !data ? (
              <div className="flex flex-col gap-2 px-5 pb-5">{Array.from({ length: 8 }, (_, i) => <SkeletonBlock key={i} className="h-9" />)}</div>
            ) : view === "table" ? (
              <IndicatorTable data={data} program={program} />
            ) : (
              <DistrictTiles data={data} />
            )}
          </div>
        </Card>
      </div>
    </div>
  )
}

function StatCards({ data, program }: { data: IndicatorData; program: Program }) {
  const t = data.totals
  const sr = data.isSexRatio
  const sum = t.a + t.b || 1
  const cards = sr
    ? [
        { label: "Male Population", value: formatInt(t.a), bar: (t.a / sum) * 100, note: `${((t.a / sum) * 100).toFixed(1)}% of population`, c: "#3768B5", icon: Users },
        { label: "Female Population", value: formatInt(t.b), bar: (t.b / sum) * 100, note: `${((t.b / sum) * 100).toFixed(1)}% of population`, c: "#9333EA", icon: Users },
        { label: "Sex Ratio (F : M)", value: `${t.ratio ?? 0} : 1000`, bar: (t.ratio ?? 0) / 10, note: "Females per 1,000 males", c: "#3D8C40", icon: Target },
        { label: "State Average", value: `${Math.round((t.average ?? 0) * 10)} : 1000`, bar: t.average ?? 0, note: "Mean of district ratios", c: "#DCB117", icon: ChartBar },
      ]
    : [
        { label: program.statLabels[0]!, value: formatInt(t.a), bar: t.pct ?? 0, note: `Across ${data.rows.length} districts`, c: "#3768B5", icon: Users },
        { label: program.statLabels[1]!, value: formatInt(t.b), bar: 100, note: "Target baseline", c: "#9333EA", icon: Target },
        { label: "Percentage", value: formatPct(t.pct ?? 0), bar: t.pct ?? 0, note: "Achieved against target", c: "#3D8C40", icon: ChartBar },
        { label: "State Average", value: formatPct(t.average ?? 0), bar: t.average ?? 0, note: "Mean of district rates", c: "#DCB117", icon: ChartBar },
      ]
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((c) => {
        const Icon = c.icon
        return (
          <div key={c.label} className="rounded-xl border p-4" style={{ background: tint(c.c, 7), borderColor: tint(c.c, 20, "transparent") }}>
            <div className="flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-lg" style={{ background: tint(c.c, 14, "transparent"), color: c.c }}>
                <Icon />
              </span>
              <Text size="small" className="text-ui-fg-subtle">
                {c.label}
              </Text>
            </div>
            <div className="tabular mt-2 text-[26px] font-semibold leading-tight">{c.value}</div>
            <div className="mt-2">
              <ProgressBar value={c.bar} color={tint(c.c, 65)} track={tint(c.c, 16)} height={5} />
            </div>
            <Text size="xsmall" className="text-ui-fg-subtle mt-1.5">
              {c.note}
            </Text>
          </div>
        )
      })}
    </div>
  )
}

function IndicatorTable({ data, program }: { data: IndicatorData; program: Program }) {
  const navigate = useNavigate()
  const [page, setPage] = useState(0)
  const pages = Math.max(1, Math.ceil(data.rows.length / PAGE))
  const p = Math.min(page, pages - 1)
  const rows = data.rows.slice(p * PAGE, p * PAGE + PAGE)
  const col1 = data.isSexRatio ? "Male Population" : program.colLabels[0]
  const col2 = data.isSexRatio ? "Female Population" : program.colLabels[1]
  const col3 = data.isSexRatio ? "F : M Ratio" : "Percentage"

  return (
    <>
      <div className="overflow-x-auto">
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.HeaderCell className="w-10">#</Table.HeaderCell>
              <Table.HeaderCell>District</Table.HeaderCell>
              <Table.HeaderCell className="text-right">{col1}</Table.HeaderCell>
              <Table.HeaderCell className="text-right">{col2}</Table.HeaderCell>
              <Table.HeaderCell className="min-w-[180px]">{col3}</Table.HeaderCell>
              <Table.HeaderCell>Status</Table.HeaderCell>
              <Table.HeaderCell className="text-right">Action</Table.HeaderCell>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {rows.map((r, i) => (
              <Table.Row key={r.district}>
                <Table.Cell className="text-ui-fg-muted tabular">{p * PAGE + i + 1}</Table.Cell>
                <Table.Cell className="font-medium">{r.district}</Table.Cell>
                <Table.Cell className="tabular text-right">{formatInt(r.a)}</Table.Cell>
                <Table.Cell className="tabular text-right">{formatInt(r.b)}</Table.Cell>
                <Table.Cell>
                  <div className="flex items-center gap-2">
                    <div className="w-24">
                      <ProgressBar value={r.pct} color={tint(STATUS_COLORS[r.status], 60)} track="var(--bg-component)" height={5} />
                    </div>
                    <span className="tabular text-xs">{data.isSexRatio ? `${Math.round(r.pct * 10)} : 1000` : formatPct(r.pct)}</span>
                  </div>
                </Table.Cell>
                <Table.Cell>
                  <StatusTag status={r.status}>{STATUS_LABEL[r.status]}</StatusTag>
                </Table.Cell>
                <Table.Cell className="text-right">
                  <Tooltip content={`Initiate action for ${r.district}`}>
                    <IconButton
                      size="small"
                      variant="transparent"
                      aria-label={`Initiate action for ${r.district}`}
                      onClick={() =>
                        navigate(
                          `../action?${new URLSearchParams({ name: r.district, level: "District", value: `${Math.round(r.pct)}%`, indicator: data.name })}`,
                        )
                      }
                    >
                      <Target className="text-chip-primary" />
                    </IconButton>
                  </Tooltip>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      </div>
      <div className="flex items-center justify-between px-5 py-3">
        <Text size="xsmall" className="text-ui-fg-subtle tabular">
          {p * PAGE + 1}–{Math.min(data.rows.length, p * PAGE + PAGE)} of {data.rows.length} districts
        </Text>
        <div className="flex items-center gap-2">
          <Text size="xsmall" className="text-ui-fg-subtle tabular">
            Page {p + 1} of {pages}
          </Text>
          <IconButton size="small" disabled={p === 0} onClick={() => setPage(p - 1)} aria-label="Previous page">
            <ChevronLeftMini />
          </IconButton>
          <IconButton size="small" disabled={p >= pages - 1} onClick={() => setPage(p + 1)} aria-label="Next page">
            <ChevronRightMini />
          </IconButton>
        </div>
      </div>
    </>
  )
}

/** Map placeholder until district boundaries are added: status-coloured tiles. */
function DistrictTiles({ data }: { data: IndicatorData }) {
  return (
    <div className="px-5 pb-5">
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-2">
        {data.rows.map((r) => (
          <li key={r.district} className="rounded-lg border px-3 py-2" style={{ background: tint(STATUS_COLORS[r.status], 14), borderColor: tint(STATUS_COLORS[r.status], 30, "transparent") }}>
            <div className="truncate text-[12px] font-medium">{r.district}</div>
            <div className="tabular text-ui-fg-subtle text-[11px]">{data.isSexRatio ? `${Math.round(r.pct * 10)} : 1000` : formatPct(r.pct)}</div>
          </li>
        ))}
      </ul>
      <div className="text-ui-fg-subtle mt-4 flex items-center justify-center gap-4 text-xs">
        {(["better", "average", "low"] as const).map((s) => (
          <span key={s} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: tint(STATUS_COLORS[s], 42) }} />
            {STATUS_LABEL[s]}
          </span>
        ))}
      </div>
      <Text size="xsmall" className="text-ui-fg-muted mt-3 text-center">
        District map will appear here once boundary data is added.
      </Text>
    </div>
  )
}

function downloadCsv(data: IndicatorData, program: Program) {
  const col1 = data.isSexRatio ? "Male Population" : program.colLabels[0]
  const col2 = data.isSexRatio ? "Female Population" : program.colLabels[1]
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`
  const lines = [["District", col1, col2, data.isSexRatio ? "F:M per 1000" : "Percentage", "Status"].map((v) => esc(v ?? ""))]
  for (const r of data.rows) lines.push([r.district, r.a, r.b, data.isSexRatio ? Math.round(r.pct * 10) : r.pct.toFixed(1), STATUS_LABEL[r.status]].map(esc))
  const blob = new Blob([lines.map((l) => l.join(",")).join("\n")], { type: "text/csv" })
  const a = document.createElement("a")
  a.href = URL.createObjectURL(blob)
  a.download = `${program.label} - ${data.name}.csv`.replace(/[\\/:*?"<>|]+/g, "-")
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  toast.success("CSV downloaded")
}
