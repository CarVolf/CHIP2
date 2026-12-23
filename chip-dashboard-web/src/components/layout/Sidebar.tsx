import { ArrowRightOnRectangle, EllipsisHorizontal, SidebarLeft, XMark } from "@medusajs/icons"
import { Avatar, Drawer, Text, Tooltip, clx, toast } from "@medusajs/ui"
import { DropdownMenu, IconButton } from "@/components/controls"
import { useEffect, type ReactNode } from "react"
import { NavLink, useLocation, useNavigate, useParams } from "react-router"
import { useAdminUsers, useLogout, useMe, useMeta, useOpenActionCount } from "@/lib/api"
import { ADMINISTRATION, DashboardIcon, OPERATIONS, PROGRAM_ORDER, programIcon, type Icon } from "@/lib/nav"

function Item({
  to,
  label,
  icon: Ico,
  color,
  badge,
  collapsed,
  end,
}: {
  to: string
  label: string
  icon: Icon
  color?: string
  badge?: number | string
  collapsed: boolean
  end?: boolean
}) {
  const link = (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        clx(
          "relative flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] outline-none transition-colors focus-visible:shadow-borders-interactive-with-focus",
          collapsed && "justify-center px-0",
          isActive ? "bg-ui-bg-highlight text-ui-fg-interactive font-medium" : "text-ui-fg-base hover:bg-ui-bg-base-hover",
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive && <span aria-hidden className="bg-ui-bg-interactive absolute -left-2.5 bottom-2 top-2 w-[3px] rounded-r" />}
          <Ico className="shrink-0" style={{ color: isActive ? "var(--fg-interactive)" : color }} />
          {!collapsed && <span className="truncate">{label}</span>}
          {!collapsed && badge ? (
            <span className="tabular text-ui-fg-error ml-auto rounded-md px-1.5 text-[11px] font-medium" style={{ background: "color-mix(in srgb, var(--tag-red-icon) 12%, transparent)" }}>
              {badge}
            </span>
          ) : null}
        </>
      )}
    </NavLink>
  )
  return collapsed ? (
    <Tooltip content={label} side="right">
      {link}
    </Tooltip>
  ) : (
    link
  )
}

function Section({ label, collapsed }: { label: string; collapsed: boolean }) {
  return collapsed ? (
    <div className="bg-ui-border-base mx-2 my-3 h-px" />
  ) : (
    <Text size="xsmall" weight="plus" className="text-ui-fg-muted mb-1 mt-4 px-2.5 uppercase tracking-wider">
      {label}
    </Text>
  )
}

/** Fixed sidebar from the md breakpoint up; on phones MobileSidebar replaces it. */
export function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  return (
    <aside
      className={clx(
        "bg-ui-bg-base border-ui-border-base sticky top-0 hidden h-screen shrink-0 flex-col border-r transition-[width] duration-200 md:flex",
        collapsed ? "w-[64px]" : "w-[232px]",
      )}
      aria-label="Main navigation"
    >
      <SidebarContent
        collapsed={collapsed}
        control={
          <IconButton size="small" variant="transparent" onClick={onToggle} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
            <SidebarLeft />
          </IconButton>
        }
      />
    </aside>
  )
}

/** The same navigation as a slide-out menu, for phones. Closes when a page is chosen. */
export function MobileSidebar({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { pathname } = useLocation()
  useEffect(() => onOpenChange(false), [pathname, onOpenChange])
  // Close it if the window grows past the breakpoint where the fixed sidebar appears.
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 768px)")
    const close = () => wide.matches && onOpenChange(false)
    wide.addEventListener("change", close)
    return () => wide.removeEventListener("change", close)
  }, [onOpenChange])

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <Drawer.Content
        aria-describedby={undefined}
        overlayProps={{ className: "z-50" }}
        className="data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left inset-y-0 left-0 right-auto z-50 w-[280px] max-w-[85vw] rounded-none border-y-0 border-l-0 max-sm:inset-x-auto max-sm:left-0 max-sm:w-[280px]"
      >
        <Drawer.Title className="sr-only">Main navigation</Drawer.Title>
        <SidebarContent
          collapsed={false}
          onNavigate={() => onOpenChange(false)}
          control={
            <Drawer.Close asChild>
              <IconButton size="small" variant="transparent" aria-label="Close menu">
                <XMark />
              </IconButton>
            </Drawer.Close>
          }
        />
      </Drawer.Content>
    </Drawer>
  )
}

function SidebarContent({ collapsed, control, onNavigate }: { collapsed: boolean; control: ReactNode; onNavigate?: () => void }) {
  const { state = "rajasthan" } = useParams()
  const { data: meta } = useMeta()
  const st = meta?.states.find((s) => s.key === state)
  const { data: me } = useMe()
  const admin = !!me && me.role === "State Admin" && me.status === "active"
  // Admins see how many registrations are waiting, on the Settings item.
  const pending = useAdminUsers("pending", admin).data?.users.length ?? 0
  const openActions = useOpenActionCount(state)
  const programs = PROGRAM_ORDER.map((k) => meta?.programs.find((p) => p.key === k)).filter((p) => !!p)

  return (
    <>
      <div className={clx("flex h-16 items-center gap-2.5 px-3", collapsed && "justify-center")}>
        {!collapsed && (
          <>
            <div className="bg-ui-bg-highlight text-ui-fg-interactive flex size-9 shrink-0 items-center justify-center rounded-lg">
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
                <path d="M12 20s-7-4.4-7-9.6A4 4 0 0 1 12 7.8a4 4 0 0 1 7 2.6C19 15.6 12 20 12 20Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="min-w-0 flex-1">
              <Text weight="plus" className="truncate text-[15px] leading-tight">
                {st?.appName ?? "CHIP 2.0"}
              </Text>
              <Text size="xsmall" className="text-ui-fg-muted truncate uppercase tracking-wide">
                Govt. of {st?.name ?? "…"}
              </Text>
            </div>
          </>
        )}
        {control}
      </div>

      {/* Also close on a click on the current page's link, which doesn't navigate. */}
      <nav onClick={(e) => (e.target as Element).closest("a") && onNavigate?.()} className="flex-1 overflow-y-auto px-2.5 pb-4">
        <Item to={`/${state}`} end label="Dashboard" icon={DashboardIcon} collapsed={collapsed} />
        <Section label="Programs" collapsed={collapsed} />
        {programs.map((p) => (
          <Item key={p.key} to={`/${state}/programs/${p.key}`} label={p.name} icon={programIcon(p.key)} color={p.color} collapsed={collapsed} />
        ))}
        <Section label="Operations" collapsed={collapsed} />
        {OPERATIONS.map((n) => (
          <Item key={n.key} to={`/${state}/${n.key}`} label={n.label} icon={n.icon} badge={n.key === "actions" && openActions !== "0" ? openActions : undefined} collapsed={collapsed} />
        ))}
        <Section label="Administration" collapsed={collapsed} />
        {ADMINISTRATION.map((n) => (
          <Item
            key={n.key}
            to={`/${state}/${n.key}`}
            label={n.label}
            icon={n.icon}
            collapsed={collapsed}
            badge={n.key === "settings" && pending ? pending : undefined}
          />
        ))}
      </nav>

      <UserMenu collapsed={collapsed} />
    </>
  )
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/)
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1]![0] : "")).toUpperCase() || "?"
}

/** Signed-in user + sign-out, pinned to the bottom of the sidebar. */
function UserMenu({ collapsed }: { collapsed: boolean }) {
  const { data: me } = useMe()
  const logout = useLogout()
  const navigate = useNavigate()
  if (!me) return null

  const signOut = () =>
    logout.mutate(undefined, {
      onSettled: () => navigate("/login", { replace: true }),
      onError: () => toast.error("Signed out on this device, but the server couldn't be reached"),
    })

  return (
    <DropdownMenu>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className={clx(
            "border-ui-border-base hover:bg-ui-bg-base-hover flex w-full items-center gap-2.5 border-t px-3 py-3 text-left outline-none focus-visible:shadow-borders-interactive-with-focus",
            collapsed && "justify-center",
          )}
          aria-label={`Account: ${me.name}`}
        >
          <Avatar fallback={initials(me.name)} size="small" />
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1">
                <Text size="small" weight="plus" className="truncate">
                  {me.name}
                </Text>
                <Text size="xsmall" className="text-ui-fg-muted truncate">
                  {me.role}
                </Text>
              </span>
              <EllipsisHorizontal className="text-ui-fg-muted shrink-0" />
            </>
          )}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Content side="top" align="start" className="z-50 min-w-[220px]">
        <div className="px-2 py-1.5">
          <Text size="small" weight="plus" className="truncate">
            {me.name}
          </Text>
          <Text size="xsmall" className="text-ui-fg-muted truncate">
            {me.email}
          </Text>
        </div>
        <DropdownMenu.Separator />
        <DropdownMenu.Item onClick={signOut} disabled={logout.isPending}>
          <ArrowRightOnRectangle className="text-ui-fg-subtle" />
          Sign out
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu>
  )
}
