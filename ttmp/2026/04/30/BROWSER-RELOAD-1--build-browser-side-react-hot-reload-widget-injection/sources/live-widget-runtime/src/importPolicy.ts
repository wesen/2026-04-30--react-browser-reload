import { parseWidgetImports } from "./importParser";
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

type Replacement = {
  start: number;
  end: number;
  value: string;
};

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

function applyReplacements(source: string, replacements: Replacement[]): string {
  return replacements
    .sort((a, b) => b.start - a.start)
    .reduce((current, replacement) => {
      return `${current.slice(0, replacement.start)}${replacement.value}${current.slice(replacement.end)}`;
    }, source);
}

function uniquePushDependency(dependencies: RuntimeModuleEntry[], entry: RuntimeModuleEntry): void {
  if (!dependencies.some((dependency) => dependency.specifier === entry.specifier && dependency.url === entry.url)) {
    dependencies.push(entry);
  }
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
    uniquePushDependency(dependencies, resolution.entry);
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

export async function validateAndRewriteImports(
  source: string,
  contextOrMode: ImportRewriteContext | ImportPolicyMode,
): Promise<ImportRewriteResult> {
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

  const imports = await parseWidgetImports(source);
  const dependencies: RuntimeModuleEntry[] = [];
  const replacements: Replacement[] = [];

  for (const parsedImport of imports) {
    if (parsedImport.kind === "dynamic") {
      throw new Error(`Dynamic import() is not supported in live widget source yet: ${parsedImport.specifier}`);
    }

    replacements.push({
      start: parsedImport.specifierStart,
      end: parsedImport.specifierEnd,
      value: rewriteSpecifier(parsedImport.specifier, context, dependencies),
    });
  }

  return {
    source: applyReplacements(source, replacements),
    dependencies,
  };
}
