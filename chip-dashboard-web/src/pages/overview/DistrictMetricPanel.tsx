import { Text, Tooltip } from "@medusajs/ui"
import { Card, CardHeader, Segmented } from "@/components/ui"
import type { MetricKey, Overview } from "@/lib/types"

// Sequential blue scale from the prototype (low → high coverage).
const SCALE = ["#E7F0FF", "#CBDEFF", "#8FB4E8", "#5486C9", "#2C5391"]

const METRIC_TABS: { value: MetricKey; label: string }[] = [
  { value: "anc", label: "ANC4+" },
  { value: "imm", label: "Immunization" },
  { value: "ncd", label: "NCD" },
]

/**
 * District performance for the selected metric. Until public district
 * boundaries are added, districts are shown as a tile grid coloured on the
 * same scale the prototype's choropleth map uses.
 */
export function DistrictMetricPanel({ metric, onMetric }: { metric: Overview["metric"]; onMetric: (m: MetricKey) => void }) {
  const { low, high } = metric
  const q = (v: number) => Math.max(0, Math.min(0.999, (v - low) / (high - low)))
  const sorted = [...metric.districts].sort((a, b) => a.value - b.value)
  const bottom = sorted.slice(0, 5)
  const top = sorted.slice(-3).reverse()

  return (
    <Card className="h-full">
      <CardHeader
        title="District performance"
        sub={`${metric.label} · all ${metric.districts.length} reporting districts`}
        actions={<Segmented label="Metric" size="small" options={METRIC_TABS} value={metric.key} onChange={onMetric} />}
      />
      <div className="grid grid-cols-1 gap-6 px-5 pb-5 lg:grid-cols-[minmax(0,1fr)_260px]">
        <div>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(92px,1fr))] gap-1.5" aria-label={`${metric.label} by district`}>
            {metric.districts.map((d) => {
              const fill = SCALE[Math.floor(q(d.value) * SCALE.length)]!
              const dark = q(d.value) >= 0.6
              return (
                <Tooltip key={d.name} content={`${d.name}: ${d.value.toFixed(1)}%`}>
                  <li
                    tabIndex={0}
                    className="flex h-12 flex-col justify-center rounded-lg px-2 outline-none focus-visible:shadow-borders-interactive-with-focus"
                    style={{ background: fill, color: dark ? "#fff" : "#1d2b45" }}
                  >
                    <span className="truncate text-[11px] font-medium leading-tight">{d.name}</span>
                    <span className="tabular text-[11px] opacity-80">{d.value.toFixed(1)}%</span>
                  </li>
                </Tooltip>
              )
            })}
          </ul>
          <div className="mt-3 flex items-center gap-2" aria-hidden>
            <Text size="xsmall" className="text-ui-fg-muted tabular">
              {low}%
            </Text>
            <div className="h-1.5 w-40 rounded-full" style={{ background: `linear-gradient(90deg, ${SCALE.join(",")})` }} />
            <Text size="xsmall" className="text-ui-fg-muted tabular">
              {high}%
            </Text>
          </div>
        </div>
        <div className="flex flex-col gap-5">
          <RankList title="Needs intervention" items={bottom} color="var(--chip-error)" low={low} high={high} />
          <RankList title="Top performing" items={top} color="var(--chip-success)" low={low} high={high} />
        </div>
      </div>
    </Card>
  )
}

function RankList({ title, items, color, low, high }: { title: string; items: { name: string; value: number }[]; color: string; low: number; high: number }) {
  return (
    <div>
      <Text size="xsmall" weight="plus" className="text-ui-fg-muted mb-2 uppercase tracking-wider">
        {title}
      </Text>
      <ul className="flex flex-col gap-2">
        {items.map((d) => {
          const w = Math.max(4, Math.min(100, ((d.value - low) / (high - low)) * 100))
          return (
            <li key={d.name} className="flex items-center gap-2 text-[13px]">
              <span className="size-1.5 shrink-0 rounded-full" style={{ background: color }} />
              <span className="w-28 truncate">{d.name}</span>
              <div className="bg-ui-bg-component h-1.5 flex-1 overflow-hidden rounded-full">
                <div className="h-full rounded-full" style={{ width: `${w}%`, background: color, opacity: 0.7 }} />
              </div>
              <span className="tabular text-ui-fg-subtle w-12 text-right text-xs">{d.value.toFixed(1)}%</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
