export type ImportPolicyMode = "strict" | "allowlist";

export type ImportPolicyViolation = {
  kind: "import_not_allowed";
  statement: string;
};

const RE_BARE_IMPORT = /^\s*import\s+(?:[\w*{,}\s]|["'][^"']+["']\s*from\s+["'][^"']+["'])/m;

const ALLOWLIST: Record<string, string> = {
  react: "https://unpkg.com/react@19.1.0/es/index.js",
  "react/jsx-runtime": "https://unpkg.com/react@19.1.0/jsx-runtime",
};

export function validateAndRewriteImports(source: string, mode: ImportPolicyMode): string {
  if (mode !== "allowlist") {
    if (RE_BARE_IMPORT.test(source)) {
      throw new Error("Bare imports are disabled in strict mode. Add APIs to host context or switch to allowlist mode.");
    }
    return source;
  }

  return source.replace(/import\s+([^'";]+)\s+from\s+["']([^"']+)["']/g, (match, bindings, rawPath) => {
    const mapped = ALLOWLIST[rawPath];
    if (!mapped) {
      throw new Error(`Import not in allowlist: ${rawPath}`);
    }
    return `import ${bindings} from "${mapped}"`;
  });
}
