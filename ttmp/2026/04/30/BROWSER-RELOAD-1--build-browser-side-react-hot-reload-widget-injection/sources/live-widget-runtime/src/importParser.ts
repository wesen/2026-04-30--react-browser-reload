import { parse } from "@babel/parser";

export type ParsedImportKind = "static" | "dynamic";

export type ParsedImport = {
  specifier: string;
  specifierStart: number;
  specifierEnd: number;
  kind: ParsedImportKind;
};

type BabelStringLiteral = {
  type: "StringLiteral";
  value: string;
  start: number | null;
  end: number | null;
};

type BabelNode = {
  type: string;
  source?: BabelStringLiteral | null;
  start?: number | null;
  end?: number | null;
  [key: string]: unknown;
};

function specifierRange(source: string, literal: BabelStringLiteral): Pick<ParsedImport, "specifierStart" | "specifierEnd"> {
  if (literal.start == null || literal.end == null) {
    throw new Error(`Unable to locate import specifier: ${literal.value}`);
  }

  // Babel's StringLiteral range includes quote characters. The rewriter only
  // replaces the inside of the string, preserving the original quote style.
  const first = source[literal.start];
  const last = source[literal.end - 1];
  if ((first === '"' || first === "'") && first === last) {
    return {
      specifierStart: literal.start + 1,
      specifierEnd: literal.end - 1,
    };
  }

  return {
    specifierStart: literal.start,
    specifierEnd: literal.end,
  };
}

function isNode(value: unknown): value is BabelNode {
  return typeof value === "object" && value !== null && typeof (value as { type?: unknown }).type === "string";
}

function visit(node: unknown, cb: (node: BabelNode) => void): void {
  if (!isNode(node)) {
    return;
  }

  cb(node);

  for (const [key, value] of Object.entries(node)) {
    if (key === "loc" || key === "start" || key === "end") {
      continue;
    }
    if (Array.isArray(value)) {
      for (const child of value) {
        visit(child, cb);
      }
    } else if (isNode(value)) {
      visit(value, cb);
    }
  }
}

export async function parseWidgetImports(source: string): Promise<ParsedImport[]> {
  const ast = parse(source, {
    sourceType: "module",
    plugins: ["jsx", "typescript"],
    errorRecovery: false,
    ranges: false,
  });

  const imports: ParsedImport[] = [];

  visit(ast, (node) => {
    if (
      (node.type === "ImportDeclaration" || node.type === "ExportNamedDeclaration" || node.type === "ExportAllDeclaration")
      && node.source?.type === "StringLiteral"
    ) {
      imports.push({
        specifier: node.source.value,
        ...specifierRange(source, node.source),
        kind: "static",
      });
      return;
    }

    if (node.type === "ImportExpression") {
      const sourceNode = node.source;
      if (isNode(sourceNode) && sourceNode.type === "StringLiteral") {
        imports.push({
          specifier: (sourceNode as BabelStringLiteral).value,
          ...specifierRange(source, sourceNode as BabelStringLiteral),
          kind: "dynamic",
        });
        return;
      }

      throw new Error("Dynamic import() with non-literal specifier is not supported in live widget source.");
    }

    if (node.type === "CallExpression" && isNode(node.callee) && node.callee.type === "Import") {
      const [sourceNode] = Array.isArray(node.arguments) ? node.arguments : [];
      if (isNode(sourceNode) && sourceNode.type === "StringLiteral") {
        imports.push({
          specifier: (sourceNode as BabelStringLiteral).value,
          ...specifierRange(source, sourceNode as BabelStringLiteral),
          kind: "dynamic",
        });
        return;
      }

      throw new Error("Dynamic import() with non-literal specifier is not supported in live widget source.");
    }
  });

  return imports;
}
