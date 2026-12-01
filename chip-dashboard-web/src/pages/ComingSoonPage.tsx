import { Tools } from "@medusajs/icons"
import { Button } from "@/components/controls"
import { Link, useParams } from "react-router"
import { usePageHeader } from "@/components/layout/AppShell"
import { Card, EmptyState } from "@/components/ui"
import { ADMINISTRATION, OPERATIONS } from "@/lib/nav"

export function ComingSoonPage({ section }: { section: string }) {
  const def = [...OPERATIONS, ...ADMINISTRATION].find((n) => n.key === section)
  const title = def?.label ?? "Coming soon"
  usePageHeader(title, "Planned for a later milestone")
  return (
    <Card>
      <EmptyState icon={<Tools />} title={`${title} is next on the roadmap`}>
        Milestone 1 covers the State Overview and the programme dashboards. This module is designed in the prototype and will be built in a
        following milestone.
      </EmptyState>
    </Card>
  )
}

export function NotFoundPage() {
  const { state } = useParams()
  usePageHeader("Page not found")
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <Card className="w-full max-w-lg">
        <EmptyState title="Page not found">This address doesn't match any screen in the dashboard.</EmptyState>
        <div className="flex justify-center pb-8">
          <Button asChild variant="secondary" size="small">
            <Link to={state ? `/${state}` : "/"}>Go to the State Overview</Link>
          </Button>
        </div>
      </Card>
    </div>
  )
}
