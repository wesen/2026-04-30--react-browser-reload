import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
  root: path.resolve(process.cwd(), "demo"),
  base: "/app/",
  build: {
    outDir: path.resolve(process.cwd(), "server/web/app"),
    emptyOutDir: true,
    sourcemap: true,
  },
});
