import { Text } from "@medusajs/ui"
import { DistrictMap, type DistrictStyle } from "@/components/DistrictMap"
import { Card, CardHeader, Segmented, tint } from "@/components/ui"
import type { MetricKey, Overview } from "@/lib/types"

// Sequential scale (low → high coverage): Medusa blue mixed into the surface,
// so it follows light/dark mode.
const SCALE = [14, 30, 50, 72, 100].map((pct) => tint("var(--tag-blue-icon)", pct))

const METRIC_TABS: { value: MetricKey; label: string }[] = [
  { value: "anc", label: "ANC4+" },
  { value: "imm", label: "Immunization" },
  { value: "ncd", label: "NCD" },
]

/** District performance for the selected metric: choropleth + ranked lists. */
export function DistrictMetricPanel({ state, metric, onMetric }: { state: string; metric: Overview["metric"]; onMetric: (m: MetricKey) => void }) {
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
        <DistrictMap
          state={state}
          label={`${metric.label} by district`}
          maxHeight={420}
          styles={Object.fromEntries(
            metric.districts.map((d): [string, DistrictStyle] => [d.name, { fill: SCALE[Math.floor(q(d.value) * SCALE.length)]!, label: `${metric.label}: ${d.value.toFixed(1)}%` }]),
          )}
          legend={
            <div className="flex items-center gap-2" aria-hidden>
              <Text size="xsmall" className="text-ui-fg-muted tabular">
                {low}%
              </Text>
              <div className="h-1.5 w-40 rounded-full" style={{ background: `linear-gradient(90deg, ${SCALE.join(",")})` }} />
              <Text size="xsmall" className="text-ui-fg-muted tabular">
                {high}%
              </Text>
            </div>
          }
        />
        <div className="flex flex-col gap-5">
          <RankList title="Needs intervention" items={bottom} color="var(--tag-red-icon)" low={low} high={high} />
          <RankList title="Top performing" items={top} color="var(--tag-green-icon)" low={low} high={high} />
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
