import type { Config } from "tailwindcss"
import medusaPreset from "@medusajs/ui-preset"

// Stock Medusa UI theme: all colours, shadows and type come from the preset.
export default {
  presets: [medusaPreset],
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}", "./node_modules/@medusajs/ui/dist/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        // Medusa's typeface; the preset names it but doesn't ship the files.
        sans: ['"Inter Variable"', "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
    },
  },
} satisfies Config
