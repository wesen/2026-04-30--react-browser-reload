import { describe, expect, it } from "vitest";
import { RuntimeModuleRegistry } from "./moduleRegistry";
import { validateAndRewriteImports } from "./importPolicy";

function testRegistry() {
  const registry = new RuntimeModuleRegistry();
  registry.register({
    specifier: "@live/base",
    url: "blob:base-module",
    kind: "base",
    trustLevel: "trusted",
    exports: ["Card", "Button"],
    createdAt: "2026-04-30T00:00:00Z",
    refCount: Number.POSITIVE_INFINITY,
    revokeOnCleanup: false,
  });
  registry.register({
    specifier: "@live/charts",
    url: "blob:charts-module",
    kind: "base",
    trustLevel: "trusted",
    exports: ["MetricGrid"],
    createdAt: "2026-04-30T00:00:00Z",
    refCount: Number.POSITIVE_INFINITY,
    revokeOnCleanup: false,
  });
  return registry;
}

const context = () => ({
  mode: "strict" as const,
  messageId: "test-widget",
  trustLevel: "trusted" as const,
  registry: testRegistry(),
});

describe("validateAndRewriteImports", () => {
  it("rewrites named imports", async () => {
    const result = await validateAndRewriteImports('import { Card } from "@live/base";\nexport default Card;', context());
    expect(result.source).toContain('from "blob:base-module"');
    expect(result.dependencies.map((dep) => dep.specifier)).toEqual(["@live/base"]);
  });

  it("rewrites multiline and namespace imports", async () => {
    const source = `import {
  Card,
  Button,
} from "@live/base";
import * as Charts from "@live/charts";
export default function Demo() { return Card && Charts; }`;

    const result = await validateAndRewriteImports(source, context());
    expect(result.source).toContain('from "blob:base-module"');
    expect(result.source).toContain('from "blob:charts-module"');
    expect(result.dependencies.map((dep) => dep.specifier)).toEqual(["@live/base", "@live/charts"]);
  });

  it("rewrites side-effect imports", async () => {
    const result = await validateAndRewriteImports('import "@live/base";\nexport default function Demo() { return null; }', context());
    expect(result.source).toContain('import "blob:base-module"');
  });

  it("rewrites re-export specifiers", async () => {
    const result = await validateAndRewriteImports('export { Card } from "@live/base";', context());
    expect(result.source).toContain('from "blob:base-module"');
  });

  it("does not rewrite comments", async () => {
    const source = '// import { Card } from "@live/base";\nexport default function Demo() { return null; }';
    const result = await validateAndRewriteImports(source, context());
    expect(result.source).toBe(source);
    expect(result.dependencies).toEqual([]);
  });

  it("rejects unknown bare imports in strict mode", async () => {
    await expect(validateAndRewriteImports('import React from "react";', context()))
      .rejects
      .toThrow('Import "react" is not a registered live widget module');
  });

  it("rejects dynamic imports", async () => {
    await expect(validateAndRewriteImports('const module = await import("@live/base");', context()))
      .rejects
      .toThrow("Dynamic import() is not supported");
  });
});
