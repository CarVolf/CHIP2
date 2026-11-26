import type { Config } from "tailwindcss"
import medusaPreset from "@medusajs/ui-preset"

export default {
  presets: [medusaPreset],
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}", "./node_modules/@medusajs/ui/dist/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Geist Variable"', "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: {
        // CHIP brand + programme colours (from the Samasta prototype tokens)
        chip: {
          primary: "var(--chip-primary)",
          "primary-hover": "var(--chip-primary-hover)",
          "primary-50": "var(--chip-primary-50)",
          success: "var(--chip-success)",
          warning: "var(--chip-warning)",
          "warning-ink": "var(--chip-warning-ink)",
          error: "var(--chip-error)",
          info: "var(--chip-info)",
          canvas: "var(--chip-canvas)",
        },
      },
    },
  },
} satisfies Config
