import {
  ArrowDownTray,
  ArrowRightMini,
  ArrowUpRightMini,
  BuildingStorefront,
  DocumentText,
  ExclamationCircle,
  InformationCircle,
  Plus,
  RocketLaunch,
  Sparkles,
  UserGroup,
  ListCheckbox,
} from "@medusajs/icons"
import { Heading, Text, clx, toast } from "@medusajs/ui"
import { Button } from "@/components/controls"
import { useState } from "react"
import { Link, useParams } from "react-router"
import { Area, AreaChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { usePageHeader } from "@/components/layout/AppShell"
import { Card, CardHeader, DeltaChip, ErrorState, ProgressBar, SkeletonBlock, tint } from "@/components/ui"
import { useMe, useMeta, useOpenActionCount, useOverview } from "@/lib/api"
import { formatInt, formatPct } from "@/lib/format"
import { programIcon } from "@/lib/nav"
import type { Kpi, MetricKey, Overview, ProgramCard } from "@/lib/types"
import { DistrictMetricPanel } from "./DistrictMetricPanel"

const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : h < 21 ? "Good evening" : "Good night"
}

const todayLabel = new Intl.DateTimeFormat("en-US", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date())

export function OverviewPage() {
  const { state = "rajasthan" } = useParams()
  const [metric, setMetric] = useState<MetricKey>("anc")
  const { data, error, refetch, isPending } = useOverview(state, metric)
  const { data: meta } = useMeta()
  const st = meta?.states.find((s) => s.key === state)
  usePageHeader("State Health Overview", st ? `${st.name} · ${st.districts} districts · synced ${data?.hero.syncedAgo ?? "…"}` : undefined)

  if (error && !data) return <Card><ErrorState error={error} onRetry={() => refetch()} /></Card>
  if (isPending || !data) return <OverviewSkeleton />

  return (
    <div className="flex flex-col gap-3">
      <Hero data={data} />

      <section aria-labelledby="program-status">
        <div className="mb-3 flex items-baseline gap-2">
          <Heading level="h2" id="program-status" className="text-[15px]">
            Program status
          </Heading>
          <Text size="small" className="text-ui-fg-subtle">
            Q1 FY 2026–27 progress against state targets
          </Text>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {data.programs.map((p) => (
            <ProgramStatusCard key={p.key} p={p} state={state} />
          ))}
        </div>
      </section>

      <QuickActions actions={data.quickActions} />

      <section aria-label="Key indicators" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        {data.kpis.map((k) => (
          <KpiCard key={k.label} k={k} />
        ))}
      </section>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <DistrictMetricPanel state={state} metric={data.metric} onMetric={setMetric} />
        </div>
        <InsightsCard data={data} />
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3">
        <RegistrationsCard data={data} />
        <DiseaseYieldCard data={data} />
        <AttentionCard data={data} />
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <CoverageTrendCard data={data} />
        </div>
        <ActivityCard data={data} />
      </div>
    </div>
  )
}

function OverviewSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading overview">
      <SkeletonBlock className="h-40" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <SkeletonBlock key={i} className="h-36" />
        ))}
      </div>
      <SkeletonBlock className="h-80" />
    </div>
  )
}

function Hero({ data }: { data: Overview }) {
  const h = data.hero
  const { state = "" } = useParams()
  const openActions = useOpenActionCount(state) // real count; the rest of the hero is sample data
  const { data: me } = useMe()
  const firstName = me?.name.split(" ")[0] ?? ""
  const stats = [
    { label: "Records today", value: formatInt(h.recordsToday) },
    { label: "ASHAs active", value: formatInt(h.ashasActive) },
    { label: "Sync health", value: formatPct(h.syncHealth), dot: true },
    { label: "Open actions", value: openActions ?? "–", alert: !!openActions && openActions !== "0" },
  ]
  return (
    <Card className="flex flex-col gap-3 p-3 lg:flex-row lg:items-center">
      <div className="min-w-0 flex-1">
        <Text size="xsmall" weight="plus" className="text-ui-fg-muted uppercase tracking-wider">
          Today · {todayLabel}
        </Text>
        <Heading level="h1" className="mt-1 text-[26px] leading-tight">
          {greeting()}
          {firstName && `, ${firstName}`}
        </Heading>
        <Text className="text-ui-fg-subtle mt-2 max-w-2xl">{h.summary}</Text>
      </div>
      <dl className="border-ui-border-base grid grid-cols-2 gap-x-8 gap-y-4 lg:grid-cols-4 lg:border-l lg:pl-8">
        {stats.map((s) => (
          <div key={s.label}>
            <dt className="text-ui-fg-subtle text-xs">{s.label}</dt>
            <dd
              className={clx("tabular mt-1 flex items-center gap-1.5 text-[22px] font-semibold", s.alert && "text-ui-fg-error")}
            >
              {s.dot && <span className="bg-ui-tag-green-icon size-2 rounded-full" aria-hidden />}
              {s.value}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}

const STATUS_TONE: Record<ProgramCard["status"], string> = {
  active: "var(--tag-green-icon)",
  approved: "var(--tag-green-icon)",
  pending: "var(--tag-orange-icon)",
}

function ProgramStatusCard({ p, state }: { p: ProgramCard; state: string }) {
  const Icon = programIcon(p.key)
  const tone = p.statusLabel === "Behind" ? "var(--tag-red-icon)" : STATUS_TONE[p.status]
  const ink = p.statusLabel === "Behind" ? "var(--tag-red-icon)" : p.status === "pending" ? "var(--tag-orange-text)" : "var(--tag-green-icon)"
  return (
    <Card className="flex flex-col gap-3 border-l-[3px] p-3" style={{ borderLeftColor: p.color }}>
      <div className="flex items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg" style={{ background: tint(p.color, 12, "transparent"), color: p.color }}>
          <Icon />
        </span>
        <div className="min-w-0 flex-1">
          <Text weight="plus" className="truncate">
            {p.name}
          </Text>
          <Text size="xsmall" className="text-ui-fg-muted">
            Updated {p.updated}
          </Text>
        </div>
        <span
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium"
          style={{ color: ink, background: tint(tone, 12, "transparent") }}
        >
          <span className="size-1.5 rounded-full" style={{ background: tone }} />
          {p.statusLabel}
        </span>
      </div>
      <div className="flex items-baseline gap-2">
        <span className="tabular text-[24px] font-semibold leading-none" style={{ color: p.color }}>
          {formatPct(p.pct)}
        </span>
        <Text size="xsmall" className="text-ui-fg-subtle">
          of {p.target} target
        </Text>
      </div>
      <ProgressBar value={p.pct} color={p.color} />
      <div className="flex items-center justify-between">
        <Text size="xsmall" className="text-ui-fg-subtle">
          <span className="tabular text-ui-fg-base font-medium">{formatInt(p.pending)}</span> pending tasks
        </Text>
        <Link
          to={`/${state}/programs/${p.key}`}
          className="text-ui-fg-interactive inline-flex items-center gap-0.5 rounded text-xs font-medium hover:underline focus-visible:shadow-borders-interactive-with-focus outline-none"
        >
          {p.cta}
          <ArrowRightMini />
        </Link>
      </div>
    </Card>
  )
}

const QUICK_ICONS = [Plus, UserGroup, ListCheckbox, DocumentText, RocketLaunch, ArrowDownTray]
const QUICK_COLORS = ["var(--tag-blue-icon)", "var(--tag-green-icon)", "var(--tag-purple-icon)", "var(--fg-subtle)", "var(--tag-orange-icon)", "var(--fg-subtle)"]

function QuickActions({ actions }: { actions: string[] }) {
  return (
    <section aria-label="Quick actions" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      {actions.map((a, i) => {
        const Icon = QUICK_ICONS[i % QUICK_ICONS.length]!
        const c = QUICK_COLORS[i % QUICK_COLORS.length]!
        return (
          <button
            key={a}
            type="button"
            onClick={() => toast.info(`${a} is coming in a later milestone`)}
            className="bg-ui-bg-base shadow-elevation-card-rest hover:shadow-elevation-card-hover flex items-center gap-3 rounded-md px-3 py-3 text-left text-[13px] font-medium outline-none transition-shadow focus-visible:shadow-borders-interactive-with-focus"
          >
            <span className="flex size-7 items-center justify-center rounded-lg" style={{ background: tint(c, 12, "transparent"), color: c }}>
              <Icon />
            </span>
            {a}
          </button>
        )
      })}
    </section>
  )
}

function Sparkline({ points, color }: { points: number[]; color: string }) {
  const min = Math.min(...points)
  const max = Math.max(...points)
  const span = max - min || 1
  const xy = points.map((p, i) => [3 + i * (50 / (points.length - 1)), 22 - ((p - min) / span) * 18] as const)
  const d = "M" + xy.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")
  const last = xy[xy.length - 1]!
  const id = `spark-${color.replace(/[^a-z0-9]/gi, "")}`
  return (
    <svg viewBox="0 0 56 26" className="h-8 w-16 shrink-0" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.25" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d}L53 26L3 26Z`} fill={`url(#${id})`} />
      <path d={d} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r="2" fill={color} />
    </svg>
  )
}

function KpiCard({ k }: { k: Kpi }) {
  return (
    <Card className="border-t-[3px] p-3" style={{ borderTopColor: k.color }}>
      <Text size="small" className="text-ui-fg-subtle">
        {k.label}
      </Text>
      <div className="mt-2 text-[26px] font-semibold leading-none tabular">{k.fmt === "pct" ? formatPct(k.target) : formatInt(k.target)}</div>
      <div className="mt-3 flex items-end justify-between gap-2">
        <DeltaChip up={k.up}>{k.trend}</DeltaChip>
        <Sparkline points={k.spark} color={k.color} />
      </div>
      <Text size="xsmall" className="text-ui-fg-muted mt-2">
        {k.note}
      </Text>
    </Card>
  )
}

const INSIGHT_TONE = { good: "var(--tag-green-icon)", info: "var(--fg-interactive)", bad: "var(--tag-red-icon)" }

function InsightsCard({ data }: { data: Overview }) {
  return (
    <Card className="flex flex-col">
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg" style={{ background: tint("var(--tag-purple-icon)", 12, "transparent"), color: "var(--tag-purple-icon)" }}>
              <Sparkles />
            </span>
            Insights
          </span>
        }
        sub={`Generated ${data.insightsGeneratedAt} from Q1 data`}
      />
      <ul className="flex flex-col gap-2.5 px-3">
        {data.insights.map((i) => (
          <li key={i.text} className="border-l-[3px] py-0.5 pl-3 text-[13px] leading-snug" style={{ borderColor: INSIGHT_TONE[i.tone] }}>
            {i.text}
          </li>
        ))}
      </ul>
      <Text size="xsmall" weight="plus" className="text-ui-fg-muted mt-3 px-3 uppercase tracking-wider">
        Recommended actions
      </Text>
      <div className="flex flex-col gap-1.5 px-3 pb-3 pt-2">
        {data.recommendedActions.map((a) => (
          <Button key={a} variant="secondary" size="small" className="justify-between" onClick={() => toast.info("Recommended actions are coming in a later milestone")}>
            {a}
            <ArrowUpRightMini />
          </Button>
        ))}
      </div>
    </Card>
  )
}

const chartTooltip = {
  contentStyle: {
    background: "var(--bg-base)",
    border: "1px solid var(--border-base)",
    borderRadius: 10,
    fontSize: 12,
    boxShadow: "0 8px 24px rgba(0,0,0,.08)",
  },
  labelStyle: { color: "var(--fg-subtle)", marginBottom: 2 },
  itemStyle: { color: "var(--fg-base)" },
}

function RegistrationsCard({ data }: { data: Overview }) {
  const rows = data.registrations.months.map((m, i) => ({ month: m, value: data.registrations.thousands[i] ?? 0 }))
  const total = data.registrations.thousands.reduce((a, b) => a + b, 0) * 1000
  return (
    <Card className="flex flex-col">
      <CardHeader title="Monthly registrations" sub="New beneficiaries onboarded (thousands)" />
      <div className="h-44 px-3">
        <ResponsiveContainer>
          <AreaChart data={rows} margin={{ top: 8, right: 12, left: 12, bottom: 0 }}>
            <defs>
              <linearGradient id="reg-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--tag-purple-icon)" stopOpacity={0.28} />
                <stop offset="1" stopColor="var(--tag-purple-icon)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--fg-muted)" }} interval={1} />
            <YAxis hide domain={[100, "dataMax + 10"]} />
            <Tooltip {...chartTooltip} formatter={(v) => [`${v}K`, "Registered"]} />
            <Area type="monotone" dataKey="value" stroke="var(--tag-purple-icon)" strokeWidth={2} fill="url(#reg-fill)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="border-ui-border-base mx-3 mb-4 mt-2 flex items-baseline gap-2 border-t pt-3">
        <span className="tabular text-[20px] font-semibold">{formatInt(total)}</span>
        <Text size="xsmall" className="text-ui-fg-subtle">
          registered in the last 12 months
        </Text>
      </div>
    </Card>
  )
}

function DiseaseYieldCard({ data }: { data: Overview }) {
  const max = Math.max(...data.diseases.map((d) => d.v))
  return (
    <Card>
      <CardHeader title="NCD screening yield" sub="Confirmed cases by condition" />
      <ul className="flex flex-col gap-3 px-3 pb-3">
        {data.diseases.map((d) => (
          <li key={d.name}>
            <div className="mb-1 flex justify-between text-[13px]">
              <span>{d.name}</span>
              <span className="tabular text-ui-fg-subtle">{formatInt(d.v)}</span>
            </div>
            <ProgressBar value={(d.v / max) * 100} color={d.color} height={8} track="var(--bg-component)" />
          </li>
        ))}
      </ul>
    </Card>
  )
}

const SEVERITY = {
  critical: { color: "var(--tag-red-icon)", icon: ExclamationCircle },
  warning: { color: "var(--tag-orange-icon)", icon: ExclamationCircle },
  info: { color: "var(--fg-interactive)", icon: InformationCircle },
}

function AttentionCard({ data }: { data: Overview }) {
  return (
    <Card>
      <CardHeader title="Attention queue" sub={`${data.attention.length} items need a decision`} />
      <ul className="flex flex-col gap-1 px-3 pb-3">
        {data.attention.map((a) => {
          const s = SEVERITY[a.severity]
          const Icon = s.icon
          return (
            <li key={a.title} className="hover:bg-ui-bg-base-hover flex gap-3 rounded-lg px-2 py-2.5">
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg" style={{ background: tint(s.color, 12, "transparent"), color: s.color }}>
                <Icon />
              </span>
              <div className="min-w-0">
                <Text size="small" weight="plus">
                  {a.title}
                </Text>
                <Text size="xsmall" className="text-ui-fg-muted">
                  {a.meta}
                </Text>
              </div>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

function CoverageTrendCard({ data }: { data: Overview }) {
  const rows = data.coverageTrend.months.map((m, i) => ({ month: m, value: data.coverageTrend.values[i] ?? 0 }))
  return (
    <Card>
      <CardHeader title="Full immunization coverage" sub={`Last 12 months against the ${data.coverageTrend.target}% state target`} />
      <div className="h-56 px-3 pb-3">
        <ResponsiveContainer>
          <LineChart data={rows} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border-base)" />
            <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--fg-muted)" }} />
            <YAxis domain={[84, 96]} ticks={[84, 87, 90, 93, 96]} tickFormatter={(v) => `${v}%`} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--fg-muted)" }} width={40} />
            <ReferenceLine y={data.coverageTrend.target} stroke="var(--tag-green-icon)" strokeDasharray="4 4" label={{ value: "Target", position: "insideTopRight", fill: "var(--tag-green-icon)", fontSize: 11 }} />
            <Tooltip {...chartTooltip} formatter={(v) => [`${Number(v).toFixed(1)}%`, "Coverage"]} />
            <Line type="monotone" dataKey="value" stroke="var(--tag-orange-icon)" strokeWidth={2.2} dot={{ r: 2.5, fill: "var(--tag-orange-icon)" }} activeDot={{ r: 4 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}

const ACTIVITY_ICON: Record<string, typeof UserGroup> = {
  user: UserGroup,
  survey: ListCheckbox,
  immunization: Plus,
  report: DocumentText,
  facility: BuildingStorefront,
}

function ActivityCard({ data }: { data: Overview }) {
  return (
    <Card>
      <CardHeader
        title="Recent activity"
        actions={
          <span className="text-ui-tag-green-icon inline-flex items-center gap-1.5 text-xs font-medium">
            <span className="bg-ui-tag-green-icon size-1.5 animate-pulse rounded-full" />
            Live
          </span>
        }
      />
      <ol className="flex flex-col px-3 pb-3">
        {data.activity.map((a) => {
          const Icon = ACTIVITY_ICON[a.kind] ?? ListCheckbox
          return (
            <li key={a.title} className="border-ui-border-base flex gap-3 border-b py-2.5 last:border-0">
              <span className="bg-ui-bg-component text-ui-fg-subtle mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full">
                <Icon />
              </span>
              <div className="min-w-0">
                <Text size="small">{a.title}</Text>
                <Text size="xsmall" className="text-ui-fg-muted">
                  {a.meta}
                </Text>
              </div>
            </li>
          )
        })}
      </ol>
    </Card>
  )
}
