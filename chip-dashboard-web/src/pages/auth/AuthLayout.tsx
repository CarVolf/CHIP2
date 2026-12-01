import { ChartBar, CheckCircleSolid, ShieldCheck, Map } from "@medusajs/icons"
import { Heading, Text, clx } from "@medusajs/ui"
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
      <aside className="bg-ui-contrast-bg-base text-ui-contrast-fg-primary relative hidden w-[44%] max-w-[560px] flex-col justify-between overflow-hidden p-10 lg:flex">
        <div className="relative flex items-center gap-3">
          <Logo />
          <div>
            <div className="text-[18px] font-semibold leading-tight">CHIP 2.0</div>
            <div className="text-[11px] uppercase tracking-wider text-ui-contrast-fg-secondary">Community Health Integrated Platform</div>
          </div>
        </div>

        <div className="relative">
          <h2 className="text-[30px] font-semibold leading-tight">Health programme data, district by district.</h2>
          <ul className="mt-8 flex flex-col gap-4">
            {POINTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-[14px] text-ui-contrast-fg-primary">
                <span className="bg-ui-contrast-bg-subtle border-ui-contrast-border-base flex size-8 shrink-0 items-center justify-center rounded-lg border">
                  <Icon />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative text-[12px] text-ui-contrast-fg-secondary">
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
      className={clx(
        "flex size-10 shrink-0 items-center justify-center rounded-xl border",
        tone === "light" ? "bg-ui-contrast-bg-subtle border-ui-contrast-border-base text-ui-contrast-fg-primary" : "bg-ui-bg-base border-ui-border-base text-ui-fg-base shadow-elevation-card-rest",
      )}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden>
        <path d="M12 20s-7-4.4-7-9.6A4 4 0 0 1 12 7.8a4 4 0 0 1 7 2.6C19 15.6 12 20 12 20Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      </svg>
    </div>
  )
}

export function SuccessBadge() {
  return (
    <span className="bg-ui-bg-highlight text-ui-fg-interactive flex size-12 items-center justify-center rounded-full">
      <CheckCircleSolid />
    </span>
  )
}
