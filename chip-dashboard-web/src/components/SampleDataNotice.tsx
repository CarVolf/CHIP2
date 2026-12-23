import { Alert } from "@medusajs/ui"
import { useParams } from "react-router"
import { useMeta } from "@/lib/api"

/** True unless the API says its figures are real, so a missing flag never hides the label. */
export const useIsSampleData = () => useMeta().data?.sampleData !== false

/** Shown above every screen whose figures come from the API's sample data. */
export function SampleDataNotice() {
  const { state } = useParams()
  const { data: meta } = useMeta()
  const sample = useIsSampleData()
  if (!meta || !sample) return null
  const name = meta.states.find((s) => s.key === state)?.name ?? "any state"
  return (
    <Alert variant="warning">
      <span className="font-medium">Sample data.</span> The figures on this page are made up for demonstration and don't describe {name}. Actions you raise are real and
      are saved.
    </Alert>
  )
}
