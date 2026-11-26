import {
  Beaker,
  Bug,
  Buildings,
  Cash,
  ChartActivity,
  CircleHalfSolid,
  CogSixTooth,
  DocumentText,
  FaceSmile,
  GridLayout,
  Heart,
  ListCheckbox,
  Map,
  Target,
  User,
  Users,
} from "@medusajs/icons"

/** Any Medusa icon component. */
export type Icon = typeof GridLayout

/** Icons and brand colours per programme key (names come from the API). */
export const PROGRAM_ICONS: Record<string, Icon> = {
  dhs: ListCheckbox,
  fp: Heart,
  mh: User,
  ncd: ChartActivity,
  ch: FaceSmile,
  imm: Beaker,
  larvae: Bug,
  sicklecell: CircleHalfSolid,
}

export const programIcon = (key: string): Icon => PROGRAM_ICONS[key] ?? ListCheckbox

/** Sidebar order follows the prototype. */
export const PROGRAM_ORDER = ["dhs", "fp", "mh", "ncd", "ch", "larvae", "sicklecell", "imm"]

export type NavLinkDef = { key: string; label: string; icon: Icon; badge?: number }

export const OPERATIONS: NavLinkDef[] = [
  { key: "incentives", label: "Incentive Management", icon: Cash },
  { key: "actions", label: "Action Tracker", icon: Target, badge: 14 },
  { key: "reports", label: "Reports", icon: DocumentText },
]

export const ADMINISTRATION: NavLinkDef[] = [
  { key: "users", label: "Platform Users", icon: Users },
  { key: "geographies", label: "Geographies", icon: Map },
  { key: "facilities", label: "Health Facilities", icon: Buildings },
  { key: "settings", label: "Settings", icon: CogSixTooth },
]

export const DashboardIcon = GridLayout

export const PROGRAM_TABS = [
  { key: "program", label: "Program View", sub: "Domain details" },
  { key: "cascade", label: "Cascade View", sub: "Data visualisation" },
  { key: "trend", label: "Trend View", sub: "Historical patterns" },
  { key: "alerts", label: "Critical Alerts", sub: "Priority issues" },
  { key: "analytics", label: "Analytics", sub: "Data insights" },
] as const

export type ProgramTab = (typeof PROGRAM_TABS)[number]["key"]
