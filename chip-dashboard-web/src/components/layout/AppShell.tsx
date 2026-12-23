import { Text } from "@medusajs/ui"
import { createContext, useContext, useEffect, useState } from "react"
import { Outlet, useParams } from "react-router"
import { useMeta } from "@/lib/api"
import { usePersistentFlag } from "@/lib/theme"
import { MobileSidebar, Sidebar } from "./Sidebar"
import { Topbar } from "./Topbar"

type Header = { title: string; sub?: string }
const HeaderCtx = createContext<(h: Header) => void>(() => {})

/** Pages call this to set the title/subtitle shown in the top bar. */
export function usePageHeader(title: string, sub?: string) {
  const set = useContext(HeaderCtx)
  useEffect(() => {
    set({ title, sub })
    document.title = `${title} · CHIP 2.0`
  }, [set, title, sub])
}

export function AppShell() {
  const [collapsed, setCollapsed] = usePersistentFlag("chip-sidebar-collapsed")
  const [menuOpen, setMenuOpen] = useState(false)
  const [header, setHeader] = useState<Header>({ title: "" })
  const { state = "" } = useParams()
  const { data: meta } = useMeta()
  const stateName = meta?.states.find((s) => s.key === state)?.name ?? ""

  return (
    <HeaderCtx.Provider value={setHeader}>
      <a href="#main" className="bg-ui-bg-base sr-only z-50 rounded px-3 py-2 focus:not-sr-only focus:fixed focus:left-2 focus:top-2">
        Skip to content
      </a>
      <div className="flex min-h-screen">
        <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} />
        <MobileSidebar open={menuOpen} onOpenChange={setMenuOpen} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar title={header.title} sub={header.sub} onMenu={() => setMenuOpen(true)} />
          <main id="main" className="flex-1 p-3">
            <Outlet />
          </main>
          <footer className="flex flex-wrap justify-between gap-2 px-3 pb-3">
            <Text size="xsmall" className="text-ui-fg-muted">
              Department of Health &amp; Family Welfare, Government of {stateName}
            </Text>
            <Text size="xsmall" className="text-ui-fg-muted">
              Software designed and developed by Khushi Baby
            </Text>
          </footer>
        </div>
      </div>
    </HeaderCtx.Provider>
  )
}
