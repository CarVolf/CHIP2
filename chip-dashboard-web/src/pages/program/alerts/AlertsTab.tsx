import { ArrowTrendingIcon } from "./icons"
import { ExclamationCircle, Heart, InformationCircle } from "@medusajs/icons"
import { Text } from "@medusajs/ui"
import { Link } from "react-router"
import { DeltaChip, tint } from "@/components/ui"
import type { Alert } from "@/lib/types"
import { useProgramCtx } from "../ProgramLayout"

const GROUP_ICONS = [ExclamationCircle, ExclamationCircle, Heart]
const GROUP_COLORS = ["var(--tag-red-icon)", "var(--tag-orange-text)", "var(--tag-blue-icon)"]

export function AlertsTab() {
  const { program } = useProgramCtx()
  return (
    <div className="flex flex-col gap-3">
      {program.alertGroups.map((g, gi) => {
        const Icon = GROUP_ICONS[gi] ?? InformationCircle
        return (
          <section key={g.label} aria-labelledby={`alert-group-${gi}`}>
            <h2 id={`alert-group-${gi}`} className="text-ui-fg-muted mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider">
              <Icon className="size-4" style={{ color: GROUP_COLORS[gi] }} />
              {g.label}
            </h2>
            <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {g.items.map((a) => (
                <li key={a.index}>
                  <AlertCard a={a} />
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

function AlertCard({ a }: { a: Alert }) {
  const fg = a.bad ? "var(--tag-red-icon)" : "var(--tag-orange-text)"
  const bg = a.bad ? tint("var(--tag-red-icon)", 11, "transparent") : tint("var(--tag-orange-icon)", 18, "transparent")
  return (
    <Link
      to={String(a.index)}
      className="bg-ui-bg-base shadow-elevation-card-rest hover:shadow-elevation-card-hover flex h-full flex-col rounded-xl p-3 outline-none transition-shadow focus-visible:shadow-borders-interactive-with-focus"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <Text weight="plus">{a.name}</Text>
          <Text size="xsmall" className="text-ui-fg-subtle mt-0.5">
            {a.desc}
          </Text>
        </div>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg" style={{ background: bg, color: fg }}>
          <ArrowTrendingIcon up={a.up} />
        </span>
      </div>
      <div className="mt-auto flex items-end justify-between gap-2 pt-3">
        <span className="tabular text-[26px] font-semibold leading-none">{a.value}</span>
        <DeltaChip up={a.up} bad={a.bad}>
          {a.delta} vs last month
        </DeltaChip>
      </div>
    </Link>
  )
}
