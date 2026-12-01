import { DocumentText } from "@medusajs/icons"
import { Link } from "react-router"
import { Card, EmptyState } from "@/components/ui"

/** Analytics isn't designed in the prototype yet; mirror its placeholder. */
export function AnalyticsTab() {
  return (
    <Card>
      <EmptyState icon={<DocumentText />} title="Analytics">
        This view is not part of the current design. Open{" "}
        <Link to="../alerts" className="text-ui-fg-interactive font-medium hover:underline">
          Critical Alerts
        </Link>{" "}
        to explore the alert-to-action flow.
      </EmptyState>
    </Card>
  )
}
