import { ArrowDownMini, ArrowDownRightMini, ArrowDownTray, ArrowUpRightMini } from "@medusajs/icons"
import { Text, Tooltip, clx, toast } from "@medusajs/ui"
import { useMemo, useState } from "react"
import { Button } from "@/components/controls"
import { Card, STATUS_COLORS, tint } from "@/components/ui"
import { useCascade } from "@/lib/api"
import { formatInt, formatShort } from "@/lib/format"
import type { CascadeBreakdown, ConversionStatus, Program } from "@/lib/types"
import { useProgramCtx, useTabActions } from "../ProgramLayout"

type Stage = { name: string; value: number }

/** Stage tone vs its target (the previous stage): ≥90 on track, ≥70 needs attention, else critical. */
const stageTone = (pct: number): ConversionStatus => (pct >= 90 ? "ok" : pct >= 70 ? "mid" : "low")
const pct1 = (x: number) => `${Math.round(x * 1000) / 10}%`
const shortName = (s: string) => s.replace(/^Total /, "")
const cascadeTitle = (s: string) => s.replace(/ Cascade$/, "")

/**
 * Cascade View, "stage blocks" layout: cascade picker on the left; on the right a
 * summary strip and centred, tapered stage bars. Selecting a stage sets what the
 * Download button (in the view tabs row) exports: that stage's lost records by block.
 */
export function CascadeTab() {
  const { state, program } = useProgramCtx()
  const [cat, setCat] = useState(0)
  const [selected, setSelected] = useState(1)

  const cascade = program.cascades[Math.min(cat, program.cascades.length - 1)]!
  const stages = cascade.stages
  const stage = Math.min(Math.max(selected, 1), stages.length - 1)
  const first = stages[0]!
  const last = stages[stages.length - 1]!

  // Block-level breakdown of the selected stage (entered = previous stage, converted = this stage).
  const breakdown = useCascade(state, program.key, cascade.index, stage, 0)

  const pickCascade = (i: number) => {
    setCat(i)
    setSelected(1)
  }

  const downloadButton = useMemo(() => {
    const ready = breakdown.data && breakdown.data.stage === stage && breakdown.data.index === cascade.index
    return (
      <Tooltip content={`Lost records by block · ${stages[stage]!.name}`}>
        <Button disabled={!ready} isLoading={breakdown.isFetching && !ready} onClick={() => ready && downloadLostRecords(breakdown.data!, program, stages, stage)}>
          <ArrowDownTray />
          Download
        </Button>
      </Tooltip>
    )
  }, [breakdown.data, breakdown.isFetching, stage, cascade.index, program, stages])
  useTabActions(downloadButton)

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-[280px_minmax(0,1fr)]">
      <Card className="self-start p-3">
        <div role="radiogroup" aria-label="Cascade" className="flex flex-col gap-2">
          {program.cascades.map((c, i) => {
            const on = i === cat
            return (
              <button
                key={c.name}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => pickCascade(i)}
                className={clx(
                  "flex w-full items-center gap-3 rounded-md border px-3 py-2.5 text-left outline-none transition-colors focus-visible:shadow-borders-interactive-with-focus",
                  on ? "border-ui-border-interactive bg-ui-bg-highlight" : "border-ui-border-base bg-ui-bg-base hover:bg-ui-bg-base-hover",
                )}
              >
                <span
                  aria-hidden
                  className={clx(
                    "flex size-4 shrink-0 items-center justify-center rounded-full border",
                    on ? "border-ui-border-interactive bg-ui-bg-interactive" : "border-ui-border-strong bg-ui-bg-base",
                  )}
                >
                  {on && <span className="bg-ui-bg-base size-1.5 rounded-full" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={clx("block truncate text-[13px] font-medium", on && "text-ui-fg-interactive")}>{cascadeTitle(c.name)}</span>
                  <span className="text-ui-fg-subtle block truncate text-[11px]">{shortName(c.stages[0]!.name)}</span>
                </span>
              </button>
            )
          })}
        </div>
      </Card>

      <Card className="flex min-w-0 flex-col gap-3 p-3">
        <Summary first={first} last={last} />
        <StageBars stages={stages} selected={stage} onSelect={setSelected} />
        <Text size="xsmall" className="text-ui-fg-muted text-center">
          Select a stage to choose what Download exports: its lost records by block.
        </Text>
      </Card>
    </div>
  )
}

function Summary({ first, last }: { first: Stage; last: Stage }) {
  const kept = last.value / first.value
  const lost = first.value - last.value
  const cells = [
    { label: first.name, value: formatInt(first.value), tone: "text-ui-fg-base" },
    { label: last.name, value: formatInt(last.value), tone: "text-ui-tag-green-text", pct: pct1(kept), up: true },
    { label: "Overall Loss", value: formatInt(lost), tone: "text-ui-tag-red-text", pct: pct1(1 - kept), up: false },
  ]
  return (
    <dl className="bg-ui-bg-subtle grid grid-cols-1 gap-3 rounded-md p-3 sm:grid-cols-3">
      {cells.map((c, i) => (
        <div key={c.label} className={clx("min-w-0", i > 0 && "sm:border-ui-border-base sm:border-l sm:pl-3")}>
          <dt className="text-ui-fg-subtle truncate text-xs">{c.label}</dt>
          <dd className={clx("tabular mt-0.5 flex flex-wrap items-baseline gap-x-1.5 text-[22px] font-semibold leading-tight", c.tone)}>
            {c.value}
            {c.pct && (
              <span className="inline-flex items-center text-[15px]">
                ({c.pct}
                {c.up ? <ArrowUpRightMini /> : <ArrowDownRightMini />})
              </span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function StageBars({ stages, selected, onSelect }: { stages: Stage[]; selected: number; onSelect: (i: number) => void }) {
  const top = stages[0]!.value
  const n = stages.length
  return (
    <ol aria-label="Cascade stages" className="flex flex-col items-center gap-2">
      {stages.map((s, i) => {
        const target = i ? stages[i - 1]!.value : s.value
        const vs = Math.round((s.value / target) * 100)
        const color = STATUS_COLORS[stageTone(vs)]
        const lost = target - s.value
        const on = i > 0 && i === selected
        // Stepped widths: full width at the top, narrowing to ~58% at the last stage.
        const width = n > 1 ? 100 - i * (42 / (n - 1)) : 100
        const content = (
          <>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold leading-tight">{s.name}</span>
              <span className="text-ui-fg-subtle tabular block text-[11px]">{pct1(s.value / top)} of total</span>
            </span>
            {i > 0 && (
              <span className="tabular shrink-0 text-right">
                <span className="flex items-center justify-end gap-0.5 text-[13px] font-semibold">
                  <ArrowDownMini className="size-3.5" />
                  {formatInt(lost)} lost
                </span>
                <span className="text-ui-fg-subtle block text-[11px]">{pct1(lost / target)} drop</span>
              </span>
            )}
            <span className="tabular w-20 shrink-0 text-right">
              <span className="block text-[15px] font-semibold">{formatShort(s.value)}</span>
              <span className="text-ui-fg-subtle block text-[11px]">Target: {formatShort(target)}</span>
            </span>
            <span className="tabular text-ui-fg-on-color shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold" style={{ background: `color-mix(in srgb, ${color} 72%, black)` }}>
              {vs}% vs target
            </span>
          </>
        )
        const barClass = "flex min-w-[min(100%,440px)] items-center gap-3 rounded-md border px-3 py-2.5 text-left"
        const barStyle = { width: `${width}%`, background: tint(color, 26), borderColor: tint(color, 55) }
        return (
          <li key={s.name} className="flex w-full justify-center">
            {i === 0 ? (
              // The first stage has no loss to export, so it isn't selectable.
              <div className={barClass} style={barStyle}>
                {content}
              </div>
            ) : (
              <button
                type="button"
                aria-pressed={on}
                aria-label={`${s.name}: ${formatShort(s.value)}, ${vs}% vs target, ${formatInt(lost)} lost`}
                onClick={() => onSelect(i)}
                className={clx(barClass, "outline-none transition-shadow focus-visible:shadow-borders-interactive-with-focus", on ? "shadow-borders-interactive-with-active" : "hover:shadow-elevation-card-hover")}
                style={barStyle}
              >
                {content}
              </button>
            )}
          </li>
        )
      })}
    </ol>
  )
}

/** CSV (opens in Excel) of records lost at `stage`, per block: entered from the previous stage minus converted. */
function downloadLostRecords(data: CascadeBreakdown, program: Program, stages: Stage[], stage: number) {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`
  const from = stages[stage - 1]!.name
  const to = stages[stage]!.name
  const rows: (string | number)[][] = [["District", "Block", from, to, "Lost", "Conversion %"]]
  for (const d of data.districts)
    for (const b of d.blocks) rows.push([d.name, b.name, b.entered, b.converted, b.entered - b.converted, b.pct])
  const blob = new Blob(["﻿" + rows.map((r) => r.map(esc).join(",")).join("\n")], { type: "text/csv;charset=utf-8" })
  const a = document.createElement("a")
  a.href = URL.createObjectURL(blob)
  a.download = `${program.label} - ${data.name} - lost at ${shortName(to)}.csv`.replace(/[\\/:*?"<>|]+/g, "-")
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  toast.success(`Downloaded lost records for ${rows.length - 1} blocks`)
}
