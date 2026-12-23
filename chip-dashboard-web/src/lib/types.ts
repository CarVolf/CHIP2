// Response shapes of the CHIP dashboard API (chip-dashboard-api, /api/v1).

export type StateInfo = { key: string; name: string; short: string; appName: string; districts: number }
export type ProgramInfo = { key: string; name: string; color: string }
export type Meta = { states: StateInfo[]; defaultState: string; programs: ProgramInfo[]; asOf: string }

export type Notification = { letter: string; color: string; title: string; desc: string; rel: string; time: string; unread: boolean }
export type Notifications = { groups: { label: string; items: Notification[] }[] }

export type ProgramCard = {
  key: string
  name: string
  color: string
  pct: number
  target: string
  pending: number
  updated: string
  status: "active" | "pending" | "approved"
  statusLabel: string
  cta: string
}

export type Kpi = {
  label: string
  target: number
  fmt: "int" | "pct"
  color: string
  trend: string
  up: boolean
  note: string
  spark: number[]
}

export type MetricKey = "anc" | "imm" | "ncd"

export type Overview = {
  state: string
  hero: { summary: string; recordsToday: number; ashasActive: number; syncHealth: number; openActions: number; syncedAgo: string }
  programs: ProgramCard[]
  quickActions: string[]
  kpis: Kpi[]
  coverageTrend: { months: string[]; values: number[]; target: number }
  registrations: { months: string[]; thousands: number[] }
  diseases: { name: string; v: number; color: string }[]
  metric: { key: MetricKey; label: string; low: number; high: number; districts: { name: string; value: number }[] }
  insights: { text: string; tone: "good" | "info" | "bad" }[]
  insightsGeneratedAt: string
  recommendedActions: string[]
  attention: { title: string; meta: string; severity: "critical" | "warning" | "info" }[]
  activity: { title: string; meta: string; kind: string }[]
}

export type PHC = { name: string; pct: number; count: number }
export type Block = { id: string; name: string; pct: number; count: number; phcs: PHC[] }
export type District = { id: string; divisionId: string; name: string; pct: number; count: number; blocks: Block[] }
export type Division = { id: string; name: string; pct: number; count: number; districts: District[] }
export type TrendFilters = {
  divisions: string[]
  districts: Record<string, string[]>
  blocks: Record<string, string[]>
  sectors: Record<string, string[]>
}
export type Geo = { state: string; divisions: Division[]; trendFilters: TrendFilters }

export type Alert = { index: number; name: string; desc: string; value: string; delta: string; up: boolean; bad: boolean; indicator: string }

export type Program = {
  key: string
  label: string
  sub: string
  color: string
  defaultRange: TrendRange
  statLabels: string[]
  colLabels: string[]
  indicatorGroups: { label: string; items: { index: number; name: string; summary: string }[] }[]
  alertGroups: { label: string; items: Alert[] }[]
  trendIndicators: { key: string; name: string; solo: boolean }[]
  cascades: { index: number; name: string; stages: { name: string; value: number }[] }[]
  cascadePeriods: string[]
}

export type IndicatorStatus = "better" | "average" | "low"
export type IndicatorData = {
  index: number
  name: string
  group: string
  isSexRatio: boolean
  rows: { district: string; a: number; b: number; pct: number; status: IndicatorStatus }[]
  totals: { a: number; b: number; pct?: number; ratio?: number; average?: number }
}

export type ConversionStatus = "ok" | "mid" | "low"
export type CascadeBreakdown = {
  index: number
  name: string
  stage: number
  period: number
  previous: number[]
  districts: {
    id: string
    name: string
    pct: number
    entered: number
    converted: number
    status: ConversionStatus
    blocks: { name: string; pct: number; entered: number; converted: number; status: ConversionStatus }[]
  }[]
}

export type TrendRange = "30d" | "12w" | "12m" | "custom"
export type TrendGeo = { division?: string; district?: string; block?: string; sector?: string }
export type TrendData = {
  range: TrendRange
  granularity: "day" | "week" | "month"
  dates: string[]
  series: Record<string, number[]>
  summaries: Record<string, { last30: number; cumulative: number }>
  geography: { state: string; division: string; district: string; block: string; sector: string }
}

export type ActionOptions = { responsible: string[]; types: string[] }
export type GeoLevel = "State" | "Division" | "District" | "Taluk" | "Block" | "PHC"
export type ActionInput = {
  program: string
  indicator: string
  geography: { name: string; level: GeoLevel; value: string }
  initiatedOn: string
  expectedBy: string
  target: string
  responsible: string
  types: string[]
  otherText: string
}
export type Action = ActionInput & { id: string; state: string; status: ActionStatus; createdBy: { id: number; name: string }; createdAt: string; closedBy?: { id: number; name: string }; closedAt?: string }
export type ActionStatus = "open" | "done"

export type Boundaries = {
  state: string
  vintage: string
  attribution: string
  license: string
  source: string
  /** Rings are [lon, lat] pairs (WGS84). A district may have several rings (islands, enclaves). */
  districts: { name: string; census: string[]; rings: [number, number][][] }[]
}

export type UserStatus = "pending" | "active" | "inactive" | "rejected"
export type User = {
  id: number
  email: string
  name: string
  mobile: string
  role: string
  state: string
  district: string
  employeeId: string
  status: UserStatus
  createdAt: string
  lastLoginAt?: string
}
export type AuthOptions = {
  roles: string[]
  states: { key: string; name: string; districts: string[] }[]
  passwordMinLength: number
  passwordMaxLength: number
}
export type Registration = {
  name: string
  email: string
  password: string
  mobile: string
  role: string
  state: string
  district: string
  employeeId: string
}
