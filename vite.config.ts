import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  // DL_QUIET=1: pages being filmed or checked must not reload when a file changes.
  server: { port: 1420, strictPort: true, hmr: process.env.DL_QUIET ? false : undefined, watch: { ignored: ["**/src-tauri/**"] } },
  build: { target: "chrome120", rollupOptions: { input: ["index.html", "wall.html", "pet.html", "trail.html"] } },
});
