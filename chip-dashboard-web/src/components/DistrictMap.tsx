import { Text } from "@medusajs/ui"
import { useMemo, useRef, useState, type ReactNode } from "react"
import { useBoundaries } from "@/lib/api"
import type { Boundaries } from "@/lib/types"
import { ErrorState, SkeletonBlock } from "./ui"

/** Fill colour plus the text shown in the tooltip / screen-reader label. */
export type DistrictStyle = { fill: string; label?: string }

const VIEW_W = 1000
const NO_DATA = "color-mix(in srgb, var(--fg-muted) 24%, var(--bg-base))"
const PAD = 8

type Projected = { name: string; d: string }

/**
 * Project lon/lat rings to SVG paths. An equirectangular projection with
 * longitude scaled by cos(mid-latitude) is accurate enough at state scale
 * and needs no map library.
 */
function project(b: Boundaries): { width: number; height: number; districts: Projected[] } {
  let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity
  for (const d of b.districts)
    for (const r of d.rings)
      for (const [lon, lat] of r) {
        if (lon < minLon) minLon = lon
        if (lon > maxLon) maxLon = lon
        if (lat < minLat) minLat = lat
        if (lat > maxLat) maxLat = lat
      }
  const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180)
  const spanX = (maxLon - minLon) * k
  const spanY = maxLat - minLat
  const scale = (VIEW_W - 2 * PAD) / spanX
  const height = Math.round(spanY * scale + 2 * PAD)
  const px = (lon: number) => PAD + (lon - minLon) * k * scale
  const py = (lat: number) => PAD + (maxLat - lat) * scale

  const districts = b.districts.map((d) => ({
    name: d.name,
    d: d.rings.map((r) => r.map(([lon, lat], i) => `${i ? "L" : "M"}${px(lon).toFixed(1)} ${py(lat).toFixed(1)}`).join("") + "Z").join(""),
  }))
  return { width: VIEW_W, height, districts }
}

/**
 * Choropleth of a state's districts. `styles` maps district name → fill (and
 * optional tooltip text); districts without an entry render as "no data".
 */
export function DistrictMap({
  state,
  styles,
  label,
  maxHeight = 460,
  legend,
}: {
  state: string
  styles: Record<string, DistrictStyle>
  label: string
  maxHeight?: number
  legend?: ReactNode
}) {
  const { data, error, refetch } = useBoundaries(state)
  const geo = useMemo(() => (data ? project(data) : null), [data])
  const [hover, setHover] = useState<{ name: string; x: number; y: number } | null>(null)
  const wrap = useRef<HTMLDivElement>(null)

  if (error) return <ErrorState error={error} onRetry={() => refetch()} />
  if (!geo || !data)
    return (
      <div style={{ height: maxHeight }}>
        <SkeletonBlock className="h-full w-full" />
      </div>
    )

  const showAt = (name: string, clientX: number, clientY: number) => {
    const r = wrap.current?.getBoundingClientRect()
    if (r) setHover({ name, x: clientX - r.left, y: clientY - r.top })
  }
  const hovered = hover ? styles[hover.name] : undefined
  const flip = hover && wrap.current ? hover.x > wrap.current.clientWidth * 0.6 : false
  const hasNoData = geo.districts.some((d) => !styles[d.name])

  return (
    <figure className="m-0">
      <div ref={wrap} className="relative mx-auto" style={{ maxWidth: (maxHeight * geo.width) / geo.height }}>
        <svg viewBox={`0 0 ${geo.width} ${geo.height}`} className="block h-auto w-full" role="img" aria-label={label}>
          {geo.districts.map((d) => {
            const s = styles[d.name]
            const on = hover?.name === d.name
            return (
              <path
                key={d.name}
                d={d.d}
                fillRule="evenodd"
                tabIndex={0}
                role="button"
                aria-label={`${d.name}: ${s?.label ?? "no data"}`}
                fill={s?.fill ?? NO_DATA}
                stroke={on ? "var(--fg-interactive-hover)" : "var(--bg-base)"}
                strokeWidth={on ? 2.6 : 1.2}
                strokeLinejoin="round"
                className="cursor-default outline-none transition-[stroke-width] duration-100"
                onMouseMove={(e) => showAt(d.name, e.clientX, e.clientY)}
                onMouseLeave={() => setHover(null)}
                onFocus={(e) => {
                  const r = (e.target as SVGPathElement).getBoundingClientRect()
                  showAt(d.name, r.left + r.width / 2, r.top + r.height / 2)
                }}
                onBlur={() => setHover(null)}
              />
            )
          })}
          {/* Re-draw the hovered district's outline on top so its border isn't hidden by neighbours. */}
          {hover && (
            <path
              d={geo.districts.find((d) => d.name === hover.name)?.d}
              fill="none"
              stroke="var(--fg-interactive)"
              strokeWidth={2.6}
              pointerEvents="none"
            />
          )}
        </svg>
        {hover && (
          <div
            className="bg-ui-bg-base shadow-elevation-tooltip pointer-events-none absolute z-10 min-w-[140px] rounded-lg px-3 py-2"
            style={{ left: hover.x, top: hover.y, transform: `translate(${flip ? "calc(-100% - 12px)" : "12px"}, -50%)` }}
            role="tooltip"
          >
            <Text size="small" weight="plus">
              {hover.name}
            </Text>
            <Text size="xsmall" className="text-ui-fg-subtle">
              {hovered?.label ?? "No data"}
            </Text>
          </div>
        )}
      </div>
      <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-4">
          {legend}
          {hasNoData && (
            <span className="text-ui-fg-subtle flex items-center gap-1.5 text-xs">
              <span className="size-2.5 rounded-sm" style={{ background: NO_DATA }} />
              No data
            </span>
          )}
        </div>
        <Text size="xsmall" className="text-ui-fg-muted">
          <a href={data.source} target="_blank" rel="noreferrer noopener" className="hover:underline">
            {data.attribution}
          </a>
        </Text>
      </figcaption>
    </figure>
  )
}
