import { ChartBar, CheckCircleSolid, ShieldCheck, Map } from "@medusajs/icons"
import { Heading, Text } from "@medusajs/ui"
import { useEffect, type ReactNode } from "react"

const POINTS = [
  { icon: ChartBar, text: "Programme coverage, cascades and trends for your state" },
  { icon: Map, text: "District maps and drill-downs to the PHC level" },
  { icon: ShieldCheck, text: "Accounts are approved by your State Admin" },
]

/** Split layout for sign-in screens: brand panel + form. */
export function AuthLayout({ title, sub, children }: { title: string; sub?: ReactNode; children: ReactNode }) {
  useEffect(() => {
    document.title = `${title} · CHIP 2.0`
  }, [title])

  return (
    <div className="bg-ui-bg-subtle flex min-h-screen">
      <aside
        className="relative hidden w-[44%] max-w-[560px] flex-col justify-between overflow-hidden p-10 text-white lg:flex"
        style={{ background: "linear-gradient(160deg, #3768B5 0%, #2C5391 62%, #1F3D6E 100%)" }}
      >
        {/* soft decorative rings */}
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full border border-white/10" />
        <div aria-hidden className="pointer-events-none absolute -right-10 -top-10 size-56 rounded-full border border-white/10" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 -left-20 size-96 rounded-full bg-white/5" />

        <div className="relative flex items-center gap-3">
          <Logo />
          <div>
            <div className="text-[18px] font-semibold leading-tight">CHIP 2.0</div>
            <div className="text-[11px] uppercase tracking-wider text-white/70">Community Health Integrated Platform</div>
          </div>
        </div>

        <div className="relative">
          <h2 className="text-[30px] font-semibold leading-tight">Health programme data, district by district.</h2>
          <ul className="mt-8 flex flex-col gap-4">
            {POINTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-[14px] text-white/90">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/12" style={{ background: "rgba(255,255,255,.12)" }}>
                  <Icon />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative text-[12px] text-white/60">
          Department of Health &amp; Family Welfare · Software designed and developed by Khushi Baby
        </div>
      </aside>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-[440px]">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <Logo tone="brand" />
            <div className="text-[17px] font-semibold">CHIP 2.0</div>
          </div>
          <Heading level="h1" className="text-[24px] leading-tight">
            {title}
          </Heading>
          {sub && <Text className="text-ui-fg-subtle mt-1.5">{sub}</Text>}
          <div className="mt-7">{children}</div>
        </div>
      </main>
    </div>
  )
}

function Logo({ tone = "light" }: { tone?: "light" | "brand" }) {
  return (
    <div
      className="flex size-10 shrink-0 items-center justify-center rounded-xl"
      style={tone === "light" ? { background: "rgba(255,255,255,.14)", color: "#fff" } : { background: "var(--chip-primary-50)", color: "var(--chip-primary)" }}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden>
        <path d="M12 20s-7-4.4-7-9.6A4 4 0 0 1 12 7.8a4 4 0 0 1 7 2.6C19 15.6 12 20 12 20Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      </svg>
    </div>
  )
}

export function SuccessBadge() {
  return (
    <span className="bg-chip-primary-50 text-chip-primary flex size-12 items-center justify-center rounded-full">
      <CheckCircleSolid />
    </span>
  )
}
