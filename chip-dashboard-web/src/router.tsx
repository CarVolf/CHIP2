import { Navigate, createBrowserRouter, useParams, useRouteError } from "react-router"
import { AppShell } from "./components/layout/AppShell"
import { Card, ErrorState } from "./components/ui"
import { useMeta } from "./lib/api"
import { PROGRAM_TABS } from "./lib/nav"
import { ComingSoonPage, NotFoundPage } from "./pages/ComingSoonPage"
import { OverviewPage } from "./pages/overview/OverviewPage"
import { AlertActionPage } from "./pages/program/alerts/AlertActionPage"
import { AlertDrillPage } from "./pages/program/alerts/AlertDrillPage"
import { AlertsTab } from "./pages/program/alerts/AlertsTab"
import { AnalyticsTab } from "./pages/program/AnalyticsTab"
import { CascadeTab } from "./pages/program/cascade/CascadeTab"
import { ProgramLayout } from "./pages/program/ProgramLayout"
import { ProgramViewTab } from "./pages/program/program-view/ProgramViewTab"
import { TrendTab } from "./pages/program/trend/TrendTab"

function RouteError() {
  const err = useRouteError()
  return (
    <div className="p-6">
      <Card>
        <ErrorState error={err instanceof Error ? err : new Error("This page failed to load")} onRetry={() => location.reload()} />
      </Card>
    </div>
  )
}

/** Unknown states render "not found" instead of a broken shell. */
function StateGuard() {
  const { state } = useParams()
  const { data: meta } = useMeta()
  if (meta && !meta.states.some((s) => s.key === state)) return <NotFoundPage />
  return <AppShell />
}

function DefaultState() {
  const { data: meta } = useMeta()
  return meta ? <Navigate to={`/${meta.defaultState}`} replace /> : null
}

const placeholders = ["incentives", "actions", "reports", "users", "geographies", "facilities", "settings"]

export const router = createBrowserRouter([
  { path: "/", element: <DefaultState />, errorElement: <RouteError /> },
  {
    path: "/:state",
    element: <StateGuard />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <OverviewPage /> },
      {
        path: "programs/:program",
        element: <ProgramLayout />,
        children: [
          { index: true, element: <Navigate to={PROGRAM_TABS[0].key} replace /> },
          { path: "program", element: <ProgramViewTab /> },
          { path: "cascade", element: <CascadeTab /> },
          { path: "trend", element: <TrendTab /> },
          { path: "alerts", element: <AlertsTab /> },
          { path: "alerts/:alert", element: <AlertDrillPage /> },
          { path: "action", element: <AlertActionPage /> },
          { path: "analytics", element: <AnalyticsTab /> },
          { path: "*", element: <NotFoundPage /> },
        ],
      },
      ...placeholders.map((p) => ({ path: p, element: <ComingSoonPage section={p} /> })),
      { path: "*", element: <NotFoundPage /> },
    ],
  },
])
