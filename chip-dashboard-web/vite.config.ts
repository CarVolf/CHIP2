import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"

// Ports 3000 and 5173 belong to another project on this machine.
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": "/src" } },
  server: {
    host: "127.0.0.1",
    port: 5180,
    strictPort: true,
    proxy: {
      // Same-origin API calls in development; the Go API listens on 8090.
      "/api": { target: "http://127.0.0.1:8090", changeOrigin: false },
    },
  },
  preview: { host: "127.0.0.1", port: 5181, strictPort: true },
})
