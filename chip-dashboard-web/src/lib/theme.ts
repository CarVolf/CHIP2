import { useCallback, useEffect, useState } from "react"

type Theme = "light" | "dark"
const KEY = "chip-theme"

const readTheme = (): Theme => (document.documentElement.classList.contains("dark") ? "dark" : "light")

/** Light/dark mode, persisted per browser. index.html applies it before paint. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(readTheme)

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark")
    try {
      localStorage.setItem(KEY, theme)
    } catch {
      // storage unavailable (private mode): theme still works for this session
    }
  }, [theme])

  const toggle = useCallback(() => setTheme((t) => (t === "dark" ? "light" : "dark")), [])
  return { theme, toggle }
}

/** Persisted boolean preference (e.g. collapsed sidebar). */
export function usePersistentFlag(key: string, initial = false) {
  const [value, setValue] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem(key)
      return v === null ? initial : v === "1"
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, value ? "1" : "0")
    } catch {
      // ignore
    }
  }, [key, value])
  return [value, setValue] as const
}
