import "./index.css"
import { Toaster, TooltipProvider } from "@medusajs/ui"
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { RouterProvider } from "react-router"
import { FiscalYearProvider } from "./components/layout/fiscal-year"
import { ApiError } from "./lib/api"
import { router } from "./router"

// A 401 from any request means the session ended (idle timeout, sign-out
// elsewhere, deactivation): mark the user signed out so the router sends
// them to /login and back here afterwards.
const onAuthError = (err: unknown) => {
  if (err instanceof ApiError && err.status === 401 && queryClient.getQueryData(["me"])) {
    queryClient.clear()
    queryClient.setQueryData(["me"], null)
  }
}

const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: onAuthError }),
  mutationCache: new MutationCache({ onError: onAuthError }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Don't retry client errors (bad params, unknown state); retry network/5xx twice.
      retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
    },
  },
})

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={200}>
        <FiscalYearProvider>
          <RouterProvider router={router} />
          <Toaster />
        </FiscalYearProvider>
      </TooltipProvider>
    </QueryClientProvider>
  </StrictMode>,
)
