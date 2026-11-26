import { ExclamationCircle } from "@medusajs/icons"
import { Button, Container, Heading, Skeleton, Text, clx } from "@medusajs/ui"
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
    <div className="flex flex-wrap items-start justify-between gap-3 px-5 pb-3 pt-4">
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

/** Small segmented control (Map view / Table view, metric switchers…). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  size = "base",
}: {
  options: SegmentOption<T>[]
  value: T
  onChange: (v: T) => void
  label: string
  size?: "small" | "base"
}) {
  return (
    <div role="radiogroup" aria-label={label} className="bg-ui-bg-component inline-flex rounded-lg p-0.5">
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={clx(
              "rounded-md px-3 font-medium transition-colors focus-visible:shadow-borders-interactive-with-focus outline-none",
              size === "small" ? "h-7 text-xs" : "h-8 text-[13px]",
              on ? "bg-ui-bg-base text-chip-primary shadow-elevation-card-rest" : "text-ui-fg-subtle hover:text-ui-fg-base",
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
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
      {icon && <div className="bg-chip-primary-50 text-chip-primary mb-1 flex size-10 items-center justify-center rounded-xl">{icon}</div>}
      <Text weight="plus">{title}</Text>
      {children && (
        <Text size="small" className="text-ui-fg-subtle max-w-md">
          {children}
        </Text>
      )}
    </div>
  )
}

/** Small up/down delta chip ("↗ 216 vs last month"). */
export function DeltaChip({ up, bad, children }: { up: boolean; bad?: boolean; children: ReactNode }) {
  const negative = bad ?? !up
  const color = negative ? "var(--chip-error)" : "var(--chip-success)"
  return (
    <span
      className="tabular inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-medium"
      style={{ color, background: tint(color, 11, "transparent") }}
    >
      <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden className={up ? "" : "rotate-90"}>
        <path d="M2 9 L9 2 M4 2 H9 V7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {children}
    </span>
  )
}

export const STATUS_COLORS = {
  better: "var(--chip-success)",
  average: "var(--chip-warning)",
  low: "var(--chip-error)",
  ok: "var(--chip-success)",
  mid: "var(--chip-warning)",
} as const

export const STATUS_INK = {
  better: "var(--chip-success)",
  average: "var(--chip-warning-ink)",
  low: "var(--chip-error)",
  ok: "var(--chip-success)",
  mid: "var(--chip-warning-ink)",
} as const

export function StatusTag({ status, children }: { status: keyof typeof STATUS_COLORS; children: ReactNode }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium"
      style={{ color: STATUS_INK[status], background: tint(STATUS_COLORS[status], 13, "transparent") }}
    >
      <span className="size-1.5 rounded-full" style={{ background: STATUS_COLORS[status] }} />
      {children}
    </span>
  )
}
