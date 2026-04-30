import { init, parse } from "es-module-lexer";

export type ParsedImportKind = "static" | "dynamic";

export type ParsedImport = {
  specifier: string;
  specifierStart: number;
  specifierEnd: number;
  kind: ParsedImportKind;
};

let lexerInitPromise: Promise<unknown> | null = null;

async function ensureLexerInitialized(): Promise<void> {
  lexerInitPromise ??= init;
  await lexerInitPromise;
}

export async function parseWidgetImports(source: string): Promise<ParsedImport[]> {
  await ensureLexerInitialized();

  const [imports] = parse(source);

  return imports.flatMap((entry) => {
    if (!entry.n) {
      if (entry.d > -1) {
        throw new Error("Dynamic import() with non-literal specifier is not supported in live widget source.");
      }
      return [];
    }

    return [{
      specifier: entry.n,
      specifierStart: entry.s,
      specifierEnd: entry.e,
      kind: entry.d > -1 ? "dynamic" : "static",
    }];
  });
}
