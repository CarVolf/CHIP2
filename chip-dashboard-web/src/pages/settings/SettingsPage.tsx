import { User as UserIcon, Users } from "@medusajs/icons"
import { Text, clx } from "@medusajs/ui"
import { NavLink, Outlet } from "react-router"
import { usePageHeader } from "@/components/layout/AppShell"
import { Card } from "@/components/ui"
import { useAdminUsers, useMe } from "@/lib/api"

export const isAdmin = (me: { role: string; status: string } | null | undefined) => !!me && me.role === "State Admin" && me.status === "active"

/** Settings: own account details, plus user approvals for State Admins. */
export function SettingsPage() {
  const { data: me } = useMe()
  const admin = isAdmin(me)
  const pending = useAdminUsers("pending", admin).data?.users.length ?? 0
  usePageHeader("Settings", "Account and access")

  const sections = [
    { to: "account", label: "My account", sub: "Your profile and sign-in details", icon: UserIcon },
    ...(admin ? [{ to: "approvals", label: "User approvals", sub: "Approve and manage dashboard accounts", icon: Users, badge: pending }] : []),
  ]

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
      <Card className="self-start p-2">
        <nav aria-label="Settings sections" className="flex flex-col gap-1">
          {sections.map(({ to, label, sub, icon: Icon, ...rest }) => {
            const badge = "badge" in rest ? rest.badge : 0
            return (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  clx(
                    "flex items-start gap-3 rounded-lg px-3 py-2.5 outline-none transition-colors focus-visible:shadow-borders-interactive-with-focus",
                    isActive ? "bg-ui-bg-highlight text-ui-fg-interactive" : "hover:bg-ui-bg-base-hover",
                  )
                }
              >
                <Icon className="mt-0.5 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium">{label}</span>
                  <span className="text-ui-fg-muted block text-[11px]">{sub}</span>
                </span>
                {badge ? (
                  <span
                    className="tabular text-ui-fg-error mt-0.5 rounded-full px-1.5 text-[11px] font-medium"
                    style={{ background: "color-mix(in srgb, var(--tag-red-icon) 12%, transparent)" }}
                    aria-label={`${badge} pending`}
                  >
                    {badge}
                  </span>
                ) : null}
              </NavLink>
            )
          })}
        </nav>
      </Card>
      <div className="min-w-0">
        <Outlet />
      </div>
    </div>
  )
}

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })

/** Settings → My account (read-only for now). */
export function AccountSettings() {
  const { data: me } = useMe()
  if (!me) return null
  const rows: [string, string][] = [
    ["Name", me.name],
    ["Email", me.email],
    ["Role", me.role],
    ["State", me.state.charAt(0).toUpperCase() + me.state.slice(1)],
    ["District", me.district || "State level"],
    ["Employee ID", me.employeeId],
    ["Mobile", me.mobile.replace(/(\d{5})(\d{5})/, "$1 $2")],
    ["Member since", dateFmt.format(new Date(me.createdAt))],
    ["Last sign-in", me.lastLoginAt ? dateFmt.format(new Date(me.lastLoginAt)) : "—"],
  ]
  return (
    <Card>
      <div className="px-5 pb-2 pt-4">
        <Text weight="plus" className="text-[16px]">
          My account
        </Text>
        <Text size="small" className="text-ui-fg-subtle">
          To change these details, ask your State Admin.
        </Text>
      </div>
      <dl className="grid grid-cols-1 gap-x-8 px-5 pb-5 sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k} className="border-ui-border-base border-b py-3">
            <dt className="text-ui-fg-muted text-[11px] uppercase tracking-wide">{k}</dt>
            <dd className="mt-0.5 text-[13px] font-medium">{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}
