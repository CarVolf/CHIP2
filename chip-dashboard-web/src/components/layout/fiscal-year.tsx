import { createContext, useContext, useMemo, useState, type ReactNode } from "react"

// Selected financial year (April–March). The fixture API does not filter by
// FY yet; this is UI state that the real API will receive as a parameter.

type FyOption = { start: number; label: string }
type FyCtx = { fy: FyOption & { quarter: string }; setFy: (start: number) => void; options: FyOption[] }

const label = (start: number) => `FY ${start}–${String((start + 1) % 100).padStart(2, "0")}`
const LATEST = 2026
const OPTIONS: FyOption[] = [0, 1, 2, 3].map((n) => ({ start: LATEST - n, label: label(LATEST - n) }))

const Ctx = createContext<FyCtx | null>(null)

export function FiscalYearProvider({ children }: { children: ReactNode }) {
  const [start, setStart] = useState(LATEST)
  const value = useMemo<FyCtx>(
    () => ({ fy: { start, label: label(start), quarter: start === LATEST ? "Q1" : "Q4" }, setFy: setStart, options: OPTIONS }),
    [start],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useFiscalYear() {
  const v = useContext(Ctx)
  if (!v) throw new Error("useFiscalYear outside FiscalYearProvider")
  return v
}
