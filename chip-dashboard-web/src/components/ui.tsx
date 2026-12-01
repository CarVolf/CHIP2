import { ArrowDownRightMini, ArrowUpRightMini, ExclamationCircle } from "@medusajs/icons"
import { Badge, Container, Heading, IconBadge, Skeleton, StatusBadge, Tabs, Text, clx } from "@medusajs/ui"
import { Button } from "@/components/controls"
import type { CSSProperties, ReactNode } from "react"

/** Mix a colour with the surface, like the prototype's color-mix() tints. */
export const tint = (color: string, pct: number, base = "var(--bg-base)") => `color-mix(in srgb, ${color} ${pct}%, ${base})`

export function Card({ className, children, style }: { className?: string; children: ReactNode; style?: CSSProperties }) {
  return (
    <Container className={clx("rounded-xl p-0", className)} style={style}>
      {children}
    </Container>
  )
}

export function CardHeader({ title, sub, actions }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 px-3 pb-3 pt-3">
      <div className="min-w-0">
        <Heading level="h3" className="text-[15px]">
          {title}
        </Heading>
        {sub && (
          <Text size="small" className="text-ui-fg-subtle mt-0.5">
            {sub}
          </Text>
        )}
      </div>
      {actions}
    </div>
  )
}

export function ProgressBar({ value, color, track, height = 6 }: { value: number; color: string; track?: string; height?: number }) {
  const v = Math.max(0, Math.min(100, value))
  return (
    <div
      className="w-full overflow-hidden rounded-full"
      style={{ height, background: track ?? tint(color, 16) }}
      role="progressbar"
      aria-valuenow={Math.round(v)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${v}%`, background: color }} />
    </div>
  )
}

export type SegmentOption<T extends string> = { value: T; label: ReactNode }

/** Segmented switcher (Map view / Table view, metric switchers…), built on Medusa Tabs. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: SegmentOption<T>[]
  value: T
  onChange: (v: T) => void
  label: string
  /** Ignored: every switcher is 40px tall now. Kept so existing callers compile. */
  size?: "small" | "base"
}) {
  return (
    <Tabs value={value} onValueChange={(v) => onChange(v as T)}>
      <Tabs.List aria-label={label} className="bg-ui-bg-component h-10 gap-0.5 rounded-md p-0.5">
        {options.map((o) => (
          <Tabs.Trigger key={o.value} value={o.value} className="h-9 rounded-md px-3.5">
            {o.label}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
    </Tabs>
  )
}

export function ErrorState({ error, onRetry, className }: { error: unknown; onRetry?: () => void; className?: string }) {
  const msg = error instanceof Error ? error.message : "Something went wrong"
  return (
    <div className={clx("flex flex-col items-center justify-center gap-2 px-6 py-10 text-center", className)} role="alert">
      <ExclamationCircle className="text-ui-fg-error" />
      <Text weight="plus">Couldn't load this data</Text>
      <Text size="small" className="text-ui-fg-subtle max-w-sm">
        {msg}. Check that the API is running on port 8090.
      </Text>
      {onRetry && (
        <Button size="small" variant="secondary" onClick={onRetry} className="mt-1">
          Try again
        </Button>
      )}
    </div>
  )
}

export function SkeletonBlock({ className }: { className?: string }) {
  return <Skeleton className={clx("rounded-lg", className)} />
}

export function EmptyState({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      {icon && (
        <IconBadge size="large" color="blue" className="mb-1">
          {icon}
        </IconBadge>
      )}
      <Text weight="plus">{title}</Text>
      {children && (
        <Text size="small" className="text-ui-fg-subtle max-w-md">
          {children}
        </Text>
      )}
    </div>
  )
}

/** Small up/down delta badge ("↗ 216 vs last month"). */
export function DeltaChip({ up, bad, children }: { up: boolean; bad?: boolean; children: ReactNode }) {
  const negative = bad ?? !up
  const Arrow = up ? ArrowUpRightMini : ArrowDownRightMini
  return (
    <Badge size="2xsmall" color={negative ? "red" : "green"} className="tabular whitespace-nowrap">
      <Arrow />
      {children}
    </Badge>
  )
}

export const STATUS_COLORS = {
  better: "var(--tag-green-icon)",
  average: "var(--tag-orange-icon)",
  low: "var(--tag-red-icon)",
  ok: "var(--tag-green-icon)",
  mid: "var(--tag-orange-icon)",
} as const

export const STATUS_INK = {
  better: "var(--tag-green-icon)",
  average: "var(--tag-orange-text)",
  low: "var(--tag-red-icon)",
  ok: "var(--tag-green-icon)",
  mid: "var(--tag-orange-text)",
} as const

const STATUS_BADGE = { better: "green", ok: "green", average: "orange", mid: "orange", low: "red" } as const

export function StatusTag({ status, children }: { status: keyof typeof STATUS_COLORS; children: ReactNode }) {
  return <StatusBadge color={STATUS_BADGE[status]}>{children}</StatusBadge>
}
