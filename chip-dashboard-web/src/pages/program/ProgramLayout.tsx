import { clx } from "@medusajs/ui"
import { useEffect, useState, type ReactNode } from "react"
import { NavLink, Outlet, useOutletContext, useParams } from "react-router"
import { usePageHeader } from "@/components/layout/AppShell"
import { Card, ErrorState, SkeletonBlock } from "@/components/ui"
import { useProgram } from "@/lib/api"
import { PROGRAM_TABS } from "@/lib/nav"
import type { Program } from "@/lib/types"
import { NotFoundPage } from "../ComingSoonPage"
import { ApiError } from "@/lib/api"

export type ProgramCtx = {
  state: string
  program: Program
  /** Put tab-specific actions (e.g. Download) at the right end of the view tabs row. */
  setTabActions: (node: ReactNode) => void
}

/** Shared data for every programme tab. */
export const useProgramCtx = () => useOutletContext<ProgramCtx>()

/** Show `node` at the right of the view tabs while the calling tab is mounted. */
export function useTabActions(node: ReactNode) {
  const { setTabActions } = useProgramCtx()
  useEffect(() => {
    setTabActions(node)
  }, [node, setTabActions])
  useEffect(() => () => setTabActions(null), [setTabActions])
}

export function ProgramLayout() {
  const { state = "", program: key = "" } = useParams()
  const { data, error, refetch } = useProgram(state, key)
  const [tabActions, setTabActions] = useState<ReactNode>(null)
  usePageHeader(data?.label ?? "", data?.sub)

  if (error instanceof ApiError && error.status === 404) return <NotFoundPage />

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Card-style view tabs (label + short description); deliberately not pills. */}
        <nav aria-label="Programme views" className="flex flex-wrap gap-2">
          {PROGRAM_TABS.map((t) => (
            <NavLink
              key={t.key}
              to={t.key}
              className={({ isActive }) =>
                clx(
                  "flex flex-col rounded-md border px-3.5 py-2 text-left outline-none transition-colors focus-visible:shadow-borders-interactive-with-focus",
                  isActive
                    ? "border-ui-border-interactive bg-ui-bg-highlight text-ui-fg-interactive"
                    : "border-ui-border-base bg-ui-bg-base text-ui-fg-base hover:bg-ui-bg-base-hover",
                )
              }
            >
              <span className="text-[13px] font-medium leading-tight">{t.label}</span>
              <span className="text-[11px] leading-tight opacity-70">{t.sub}</span>
            </NavLink>
          ))}
        </nav>
        {tabActions && <div className="flex items-center gap-2">{tabActions}</div>}
      </div>
      {error ? (
        <Card>
          <ErrorState error={error} onRetry={() => refetch()} />
        </Card>
      ) : data ? (
        <Outlet context={{ state, program: data, setTabActions } satisfies ProgramCtx} />
      ) : (
        <SkeletonBlock className="h-[480px]" />
      )}
    </div>
  )
}
