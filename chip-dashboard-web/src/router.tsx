import { Navigate, Outlet, createBrowserRouter, useLocation, useParams, useRouteError } from "react-router"
import { AppShell } from "./components/layout/AppShell"
import { Card, ErrorState, SkeletonBlock } from "./components/ui"
import { useMe } from "./lib/api"
import { PROGRAM_TABS } from "./lib/nav"
import { ActionTrackerPage } from "./pages/actions/ActionTrackerPage"
import { LoginPage } from "./pages/auth/LoginPage"
import { RegisterPage } from "./pages/auth/RegisterPage"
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
import { AccountSettings, SettingsPage, isAdmin } from "./pages/settings/SettingsPage"
import { UserApprovals } from "./pages/settings/UserApprovals"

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

function Splash() {
  return (
    <div className="flex min-h-screen items-center justify-center p-6" aria-busy="true" aria-label="Loading">
      <SkeletonBlock className="h-10 w-48" />
    </div>
  )
}

/** Everything below needs a signed-in user; otherwise go to /login and come back. */
function RequireAuth() {
  const { data: me, isPending, error, refetch } = useMe()
  const { pathname, search } = useLocation()
  if (isPending) return <Splash />
  if (error)
    return (
      <div className="p-6">
        <Card>
          <ErrorState error={error} onRetry={() => refetch()} />
        </Card>
      </div>
    )
  if (!me) return <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}`} replace />
  return <Outlet />
}

/** Users only have access to their own state: send them there. */
function StateGuard() {
  const { state } = useParams()
  const { data: me } = useMe()
  const { pathname } = useLocation()
  if (me && state !== me.state) return <Navigate to={pathname.replace(/^\/[^/]+/, `/${me.state}`)} replace />
  return <AppShell />
}

function DefaultState() {
  const { data: me } = useMe()
  return me ? <Navigate to={`/${me.state}`} replace /> : null
}

const placeholders = ["incentives", "reports", "users", "geographies", "facilities"]

/** Settings opens on approvals for State Admins, otherwise on My account. */
function SettingsIndex() {
  const { data: me } = useMe()
  return <Navigate to={isAdmin(me) ? "approvals" : "account"} replace />
}

export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage />, errorElement: <RouteError /> },
  { path: "/register", element: <RegisterPage />, errorElement: <RouteError /> },
  {
    element: <RequireAuth />,
    errorElement: <RouteError />,
    children: [
      { path: "/", element: <DefaultState /> },
      {
        path: "/:state",
        element: <StateGuard />,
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
          {
            path: "settings",
            element: <SettingsPage />,
            children: [
              { index: true, element: <SettingsIndex /> },
              { path: "account", element: <AccountSettings /> },
              { path: "approvals", element: <UserApprovals /> },
            ],
          },
          { path: "actions", element: <ActionTrackerPage /> },
          ...placeholders.map((p) => ({ path: p, element: <ComingSoonPage section={p} /> })),
          { path: "*", element: <NotFoundPage /> },
        ],
      },
    ],
  },
])
