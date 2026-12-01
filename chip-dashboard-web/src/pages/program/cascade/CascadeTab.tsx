import { ArrowDownMini, ChevronDown } from "@medusajs/icons"
import { Text, clx } from "@medusajs/ui"
import { DropdownMenu, Button } from "@/components/controls"
import { useState } from "react"
import { Card, ProgressBar, Segmented, STATUS_COLORS, STATUS_INK, tint } from "@/components/ui"
import { useCascade, useMeta } from "@/lib/api"
import { formatInt, formatShort } from "@/lib/format"
import type { ConversionStatus } from "@/lib/types"
import { useProgramCtx } from "../ProgramLayout"

type Stage = { name: string; value: number }
type Compare = "off" | "period" | "cascade"

const CAT_COLORS = ["var(--tag-blue-icon)", "var(--tag-purple-icon)", "var(--tag-green-icon)"]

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
  const [period, setPeriod] = useState(0)
  const [compare, setCompare] = useState<Compare>("off")

  const cascade = program.cascades[Math.min(cat, program.cascades.length - 1)]!
  const stages = cascade.stages
  const vals = stages.map((s) => s.value)
  const big = biggestDrop(vals)
  const last = stages.length - 1
  const other = program.cascades.length > 1 ? program.cascades[(cat + 1) % program.cascades.length] : undefined

  // Only the previous-period values are needed (for "Previous period" compare).
  const previous = useCascade(state, program.key, cascade.index, 1, period)


  const compareOptions = [
    { value: "off" as const, label: "No compare" },
    { value: "period" as const, label: "Previous period" },
    ...(other ? [{ value: "cascade" as const, label: "Other cascade" }] : []),
  ]

  const summary = [
    { c: "var(--tag-blue-icon)", label: `Start · ${stages[0]!.name}`, value: formatShort(vals[0]!), note: `Stage 1 of ${stages.length}` },
    { c: "var(--tag-green-icon)", label: `End · ${stages[last]!.name}`, value: formatShort(vals[last]!), note: `Stage ${stages.length} of ${stages.length}` },
    { c: "var(--tag-purple-icon)", label: "Overall conversion", value: `${((vals[last]! / vals[0]!) * 100).toFixed(1)}%`, note: `${formatInt(vals[0]! - vals[last]!)} lost from start to end` },
    { c: "var(--tag-red-icon)", label: "Biggest drop", value: pct1(dropOf(vals, big)), note: `${stages[big - 1]!.name} → ${stages[big]!.name}` },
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
                <DropdownMenu.Item key={p} onClick={() => setPeriod(i)} className={clx(i === period && "text-ui-fg-interactive font-medium")}>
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
            <Text weight="plus" className="text-ui-fg-interactive">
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
                  onClick={() => setCat(i)}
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
          </div>
        </Card>

        <Card className="min-w-0 px-5 py-4">
          <Text size="xsmall" weight="plus" className="text-ui-fg-interactive uppercase tracking-wider">
            {program.label}
          </Text>
          <Text weight="plus" className="text-[16px]">
            {cascade.name}
          </Text>
          <div className={clx("mt-4 grid gap-6", compare === "cascade" && other && "xl:grid-cols-2")}>
            <Funnel
              stages={stages}
              previous={compare === "period" ? previous.data?.previous : undefined}
              previousLabel={["Last month", "Month before", "Previous quarter", "Previous 6 months", "Last year"][period]}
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

    </div>
  )
}

function Funnel({ stages, previous, previousLabel }: { stages: Stage[]; previous?: number[]; previousLabel?: string }) {
  const vals = stages.map((s) => s.value)
  const big = biggestDrop(vals)
  const top = vals[0]!
  return (
    <ol className="flex flex-col items-center">
      {stages.map((s, i) => {
        const prev = i ? vals[i - 1]! : s.value
        const vs = Math.round((s.value / prev) * 100)
        const tone = stageTone(vs)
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
        return (
          <li key={s.name} className="flex w-full flex-col items-center">
            {i > 0 && (
              <div className="flex flex-col items-center py-1">
                <span
                  className="h-2.5 w-px"
                  style={{ background: biggest ? tint(STATUS_COLORS.low, 45) : "var(--border-base)" }}
                />
                <span
                  className="tabular flex items-center gap-1 text-[11px]"
                  style={{ color: biggest ? STATUS_INK.low : "var(--fg-muted)", fontWeight: biggest ? 600 : 500 }}
                >
                  <ArrowDownMini className="size-3.5" />
                  {formatInt(prev - s.value)} lost · {pct1(dropOf(vals, i))} drop
                  {biggest && <span className="ml-1 rounded px-1.5 py-px text-[10px] uppercase" style={{ background: tint(STATUS_COLORS.low, 12, "transparent"), color: STATUS_INK.low }}>Biggest drop</span>}
                </span>
                <span className="h-2.5 w-px" style={{ background: "var(--border-base)" }} />
              </div>
            )}
            <div
              className="flex min-w-[280px] items-center gap-3 rounded-xl border px-3.5 py-3"
              style={{ width: `${width}%`, background: "var(--bg-base)", borderColor: biggest ? tint(STATUS_COLORS.low, 30, "transparent") : "var(--border-base)" }}
            >
              {body}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
