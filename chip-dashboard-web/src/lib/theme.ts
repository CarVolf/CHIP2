import { useCallback, useEffect, useState } from "react"

type Theme = "light" | "dark"
// Only an explicit choice from the toggle is stored. (The old "chip-theme"
// key was also written automatically from the OS setting, so it's ignored.)
// Keep in sync with the inline script in index.html.
const KEY = "chip-theme-choice"

const readTheme = (): Theme => (document.documentElement.classList.contains("dark") ? "dark" : "light")

const apply = (theme: Theme) => {
  document.documentElement.classList.toggle("dark", theme === "dark")
  document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')?.setAttribute("content", theme)
}

/** Light by default; dark only when the user picks it. index.html applies it before paint. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(readTheme)

  useEffect(() => apply(theme), [theme])

  const toggle = useCallback(() => {
    setTheme((t) => {
      const next: Theme = t === "dark" ? "light" : "dark"
      try {
        localStorage.setItem(KEY, next)
      } catch {
        // storage unavailable (private mode): the choice lasts for this visit only
      }
      return next
    })
  }, [])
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
