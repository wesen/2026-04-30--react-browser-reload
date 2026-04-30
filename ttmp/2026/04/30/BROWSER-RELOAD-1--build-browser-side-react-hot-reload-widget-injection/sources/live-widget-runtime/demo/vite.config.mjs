import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
  root: path.resolve(process.cwd(), "demo"),
  build: {
    outDir: path.resolve(process.cwd(), "server/web/app"),
    emptyOutDir: true,
    sourcemap: true,
    lib: {
      entry: path.resolve(process.cwd(), "demo/src/main.tsx"),
      formats: ["es"],
      fileName: () => "demo-app.js",
    },
    rollupOptions: {
      output: {
        entryFileNames: "demo-app.js",
        chunkFileNames: "chunks/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash][extname]",
      },
    },
  },
});
