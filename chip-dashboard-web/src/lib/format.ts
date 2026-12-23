// Number formatting in the Indian system (lakh / crore grouping), matching
// the prototype's IN() helper.

const intFmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 })

export const formatInt = (n: number) => intFmt.format(Math.round(n))

export const formatPct = (n: number, digits = 1) => `${n.toFixed(digits)}%`

/** 12,50,000 → "12.50 L"; 3,40,00,000 → "3.40 Cr". */
export const formatShort = (n: number) => {
  if (n >= 1e7) return `${(n / 1e7).toFixed(2)} Cr`
  if (n >= 1e5) return `${(n / 1e5).toFixed(2)} L`
  return formatInt(n)
}

/** Chart axis labels: 12000 → "12K", 150000 → "1.5L". */
export const formatAxis = (v: number) => {
  const t = (x: number) => String(Math.round(x * 10) / 10)
  if (v >= 1e7) return `${t(v / 1e7)}Cr`
  if (v >= 1e5) return `${t(v / 1e5)}L`
  if (v >= 1000) return `${t(v / 1000)}K`
  return String(Math.round(v))
}

const dayFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
const monthFmt = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" })
const longFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
const weekdayFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
const monthLongFmt = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })

/** Parse YYYY-MM-DD as a UTC date (no local time-zone shift). */
export const parseDay = (s: string) => new Date(`${s}T00:00:00Z`)
export const toDay = (d: Date) => d.toISOString().slice(0, 10)

/** Today as YYYY-MM-DD in the user's own time zone (toDay would give yesterday until 05:30 IST). */
export const localToday = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

export const formatTick = (s: string, granularity: "day" | "week" | "month") =>
  granularity === "month" ? monthFmt.format(parseDay(s)) : dayFmt.format(parseDay(s))

export const formatTipDate = (s: string, granularity: "day" | "week" | "month") => {
  const d = parseDay(s)
  if (granularity === "month") return monthLongFmt.format(d)
  if (granularity === "week") return `Week of ${longFmt.format(d)}`
  return weekdayFmt.format(d)
}

export const formatLongDate = (s: string) => longFmt.format(parseDay(s))
