import { defaultRuntimeModuleRegistry, type RuntimeModuleEntry, type RuntimeModuleRegistry } from "./moduleRegistry";
import type { ImportPolicyMode, WidgetTrustLevel } from "./types";

export type { ImportPolicyMode } from "./types";

export type ImportPolicyViolation = {
  kind: "import_not_allowed";
  statement: string;
};

export type ImportRewriteContext = {
  mode: ImportPolicyMode;
  messageId: string;
  trustLevel: WidgetTrustLevel;
  registry?: RuntimeModuleRegistry;
  allowWidgetImports?: boolean;
};

export type ImportRewriteResult = {
  source: string;
  dependencies: RuntimeModuleEntry[];
};

const RE_BARE_IMPORT = /^\s*import\s+(?:[\w*{},\s]+\s+from\s+)?["']([^"']+)["'];?/gm;
const RE_FROM_IMPORT = /\bfrom\s+["']([^"']+)["']/gm;
const RE_DYNAMIC_IMPORT = /\bimport\s*\(\s*["']([^"']+)["']\s*\)/m;

const URL_ALLOWLIST: Record<string, string> = {
  "react/jsx-runtime": "https://unpkg.com/react@19.1.0/jsx-runtime",
};

function isRelativeOrAbsoluteUrl(specifier: string): boolean {
  return specifier.startsWith("./")
    || specifier.startsWith("../")
    || specifier.startsWith("/")
    || specifier.startsWith("http://")
    || specifier.startsWith("https://")
    || specifier.startsWith("blob:")
    || specifier.startsWith("data:");
}

function rewriteSpecifier(
  specifier: string,
  context: Required<ImportRewriteContext>,
  dependencies: RuntimeModuleEntry[],
): string {
  if (isRelativeOrAbsoluteUrl(specifier)) {
    return specifier;
  }

  const resolution = context.registry.resolve(specifier, {
    messageId: context.messageId,
    trustLevel: context.trustLevel,
    allowWidgetImports: context.allowWidgetImports,
  });

  if (resolution.allowed) {
    dependencies.push(resolution.entry);
    return resolution.url;
  }

  if (context.mode === "allowlist") {
    const mapped = URL_ALLOWLIST[specifier];
    if (mapped) {
      return mapped;
    }
  }

  if (context.mode === "strict") {
    throw new Error(`Bare imports are disabled in strict mode. Import "${specifier}" is not a registered live widget module.`);
  }

  throw new Error(`Import not in allowlist: ${specifier}. ${resolution.reason}`);
}

export function validateAndRewriteImports(
  source: string,
  contextOrMode: ImportRewriteContext | ImportPolicyMode,
): ImportRewriteResult {
  const context: Required<ImportRewriteContext> = typeof contextOrMode === "string"
    ? {
        mode: contextOrMode,
        messageId: "unknown",
        trustLevel: "trusted",
        registry: defaultRuntimeModuleRegistry,
        allowWidgetImports: false,
      }
    : {
        registry: defaultRuntimeModuleRegistry,
        allowWidgetImports: false,
        ...contextOrMode,
      };

  const dynamicImport = RE_DYNAMIC_IMPORT.exec(source);
  if (dynamicImport) {
    throw new Error(`Dynamic import() is not supported in live widget source yet: ${dynamicImport[1]}`);
  }

  const dependencies: RuntimeModuleEntry[] = [];
  let rewritten = source.replace(RE_FROM_IMPORT, (match, specifier: string) => {
    const replacement = rewriteSpecifier(specifier, context, dependencies);
    return match.replace(specifier, replacement);
  });

  rewritten = rewritten.replace(RE_BARE_IMPORT, (match, specifier: string) => {
    const replacement = rewriteSpecifier(specifier, context, dependencies);
    return match.replace(specifier, replacement);
  });

  return { source: rewritten, dependencies };
}
