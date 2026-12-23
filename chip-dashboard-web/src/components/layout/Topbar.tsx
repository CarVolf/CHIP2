import { ArrowDownTray, BellAlert, Calendar, ChevronDown, Map, Moon, Sun } from "@medusajs/icons"
import { Kbd, Popover, Text, toast } from "@medusajs/ui"
import { DropdownMenu, Button, IconButton, Input } from "@/components/controls"
import { useEffect, useMemo, useRef, useState } from "react"
import { useLocation, useNavigate, useParams } from "react-router"
import { useMeta, useNotifications } from "@/lib/api"
import { useIsSampleData } from "@/components/SampleDataNotice"
import { useTheme } from "@/lib/theme"
import { useFiscalYear } from "./fiscal-year"

export function Topbar({ title, sub }: { title: string; sub?: string }) {
  const { state = "rajasthan" } = useParams()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { data: meta } = useMeta()
  const { theme, toggle } = useTheme()
  const { fy, setFy, options: fyOptions } = useFiscalYear()
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const stateName = meta?.states.find((s) => s.key === state)?.name ?? "…"
  const switchState = (key: string) => {
    // Keep the user on the same screen in the other state.
    navigate(pathname.replace(/^\/[^/]+/, `/${key}`))
  }

  return (
    <header className="bg-ui-bg-base/90 border-ui-border-base sticky top-0 z-20 flex h-16 items-center gap-3 border-b px-3 backdrop-blur">
      <div className="min-w-0">
        <Text weight="plus" className="truncate text-[17px] leading-tight">
          {title}
        </Text>
        {sub && (
          <Text size="xsmall" className="text-ui-fg-subtle truncate">
            {sub}
          </Text>
        )}
      </div>

      <div className="mx-auto hidden w-full min-w-[220px] max-w-sm xl:block">
        <div className="relative">
          <Input
            ref={searchRef}
            type="search"
            size="small"
            placeholder="Search beneficiaries, facilities, ASHAs…"
            aria-label="Search"
            onKeyDown={(e) => {
              if (e.key === "Enter" && e.currentTarget.value.trim()) toast.info("Search is coming in a later milestone")
            }}
          />
          <Kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2">⌘K</Kbd>
        </div>
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-2">
        <DropdownMenu>
          <DropdownMenu.Trigger asChild>
            <Button variant="secondary" size="small" aria-label={`State: ${stateName}`}>
              <Map />
              {stateName}
              <ChevronDown className="text-ui-fg-muted" />
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="end" className="min-w-[240px]">
            <DropdownMenu.Label>Switch state</DropdownMenu.Label>
            <DropdownMenu.RadioGroup value={state} onValueChange={switchState}>
              {meta?.states.map((s) => (
                <DropdownMenu.RadioItem key={s.key} value={s.key}>
                  {s.name}
                  <span className="text-ui-fg-muted txt-compact-xsmall ml-auto pl-4">{s.districts} districts</span>
                </DropdownMenu.RadioItem>
              ))}
            </DropdownMenu.RadioGroup>
          </DropdownMenu.Content>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenu.Trigger asChild>
            <Button variant="secondary" size="small" aria-label={`Financial year: ${fy.label}`}>
              <Calendar />
              <span className="tabular">
                {fy.label} · {fy.quarter}
              </span>
              <ChevronDown className="text-ui-fg-muted" />
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="end" className="min-w-[200px]">
            <DropdownMenu.Label>Financial year</DropdownMenu.Label>
            <DropdownMenu.RadioGroup value={String(fy.start)} onValueChange={(v) => setFy(Number(v))}>
              {fyOptions.map((o) => (
                <DropdownMenu.RadioItem key={o.start} value={String(o.start)}>
                  {o.label}
                </DropdownMenu.RadioItem>
              ))}
            </DropdownMenu.RadioGroup>
          </DropdownMenu.Content>
        </DropdownMenu>

        <NotificationsButton />

        <IconButton variant="transparent" onClick={toggle} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}>
          {theme === "dark" ? <Sun /> : <Moon />}
        </IconButton>

        <DropdownMenu>
          <DropdownMenu.Trigger asChild>
            <Button size="small">
              <ArrowDownTray />
              Export
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="end" className="min-w-[240px]">
            <DropdownMenu.Label>Export {title}</DropdownMenu.Label>
            <DropdownMenu.Item onClick={() => toast.info("Excel export is coming in a later milestone")}>
              <div>
                <div>Download as Excel</div>
                <div className="text-ui-fg-muted text-xs">Current view, applied filters</div>
              </div>
            </DropdownMenu.Item>
            <DropdownMenu.Item onClick={() => toast.info("PDF export is coming in a later milestone")}>
              <div>
                <div>Download as PDF</div>
                <div className="text-ui-fg-muted text-xs">Formatted one-page summary</div>
              </div>
            </DropdownMenu.Item>
            <DropdownMenu.Separator />
            <DropdownMenu.Item onClick={() => navigate(`/${state}/reports`)}>
              <div>
                <div>Open Reports</div>
                <div className="text-ui-fg-muted text-xs">Choose fields and geography</div>
              </div>
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu>
      </div>
    </header>
  )
}

function NotificationsButton() {
  const { data } = useNotifications()
  const sample = useIsSampleData()
  const [read, setRead] = useState<Record<string, boolean>>({})
  const groups = useMemo(
    () =>
      (data?.groups ?? []).map((g) => ({
        label: g.label,
        items: g.items.map((n, i) => ({ ...n, id: `${g.label}-${i}`, unread: n.unread && !read[`${g.label}-${i}`] })),
      })),
    [data, read],
  )
  const unread = groups.some((g) => g.items.some((n) => n.unread))
  const markAll = () => {
    const next: Record<string, boolean> = {}
    groups.forEach((g) => g.items.forEach((n) => (next[n.id] = true)))
    setRead(next)
  }

  return (
    <Popover>
      <Popover.Trigger asChild>
        <IconButton variant="transparent" aria-label={unread ? "Notifications (unread)" : "Notifications"} className="relative">
          <BellAlert />
          {unread && <span className="bg-ui-tag-red-icon absolute right-1.5 top-1.5 size-2 rounded-full ring-2 ring-[var(--bg-base)]" />}
        </IconButton>
      </Popover.Trigger>
      <Popover.Content align="end" className="w-[380px] p-0">
        <div className="flex items-center justify-between px-4 py-3">
          <Text weight="plus">{sample ? "Sample notifications" : "Notifications"}</Text>
          <Button variant="transparent" size="small" onClick={markAll} disabled={!unread}>
            Mark all as read
          </Button>
        </div>
        <div className="max-h-[420px] overflow-y-auto pb-2">
          {groups.map((g) => (
            <div key={g.label}>
              <Text size="xsmall" weight="plus" className="text-ui-fg-muted px-4 pb-1 pt-2 uppercase tracking-wide">
                {g.label}
              </Text>
              {g.items.map((n) => (
                <div key={n.id} className="hover:bg-ui-bg-base-hover flex gap-3 px-4 py-2.5">
                  <span
                    className="flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                    style={{ background: n.color }}
                    aria-hidden
                  >
                    {n.letter}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-2">
                      <Text size="small" weight="plus" className="flex-1">
                        {n.title}
                      </Text>
                      {n.unread && <span className="bg-ui-bg-interactive mt-1.5 size-2 shrink-0 rounded-full" aria-label="Unread" />}
                    </div>
                    <Text size="xsmall" className="text-ui-fg-subtle">
                      {n.desc}
                    </Text>
                    <Text size="xsmall" className="text-ui-fg-muted mt-0.5">
                      {n.rel} · {n.time}
                    </Text>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </Popover.Content>
    </Popover>
  )
}
