import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Relative base so assets, the manifest, and icons resolve under the
// GitHub Pages project path (including a repo name that starts with "-").
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: { sourcemap: false },
  worker: { format: "es" },
  optimizeDeps: { exclude: ["@huggingface/transformers"] },
  server: { host: "0.0.0.0", port: 5173, strictPort: true },
  preview: { host: "0.0.0.0", port: 4173, strictPort: true },
});
