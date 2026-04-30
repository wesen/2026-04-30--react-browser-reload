import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const wasmPath = require.resolve("esbuild-wasm/esbuild.wasm");
const outPath = path.resolve(process.cwd(), "server/web/esbuild.wasm");

if (!existsSync(wasmPath)) {
  throw new Error(`Unable to find esbuild wasm at ${wasmPath}`);
}

mkdirSync(path.dirname(outPath), { recursive: true });
copyFileSync(wasmPath, outPath);
console.log(`copied ${wasmPath} -> ${outPath}`);
