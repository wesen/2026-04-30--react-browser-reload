import { describe, expect, it } from "vitest";
import { RuntimeModuleRegistry, widgetModuleSpecifier } from "./moduleRegistry";

function compiledWidget(id: string) {
  return {
    url: `blob:${id}`,
    trustLevel: "trusted" as const,
    ownerMessageId: id,
    sourceHash: `hash-${id}`,
    createdAt: "2026-04-30T00:00:00Z",
    refCount: 1,
    revokeOnCleanup: false,
  };
}

describe("RuntimeModuleRegistry widget dependencies", () => {
  it("registers compiled widgets under @live/widgets/<id>", () => {
    const registry = new RuntimeModuleRegistry();
    registry.registerCompiledWidget(compiledWidget("widget-001"));

    const resolved = registry.resolve(widgetModuleSpecifier("widget-001"), {
      messageId: "widget-002",
      trustLevel: "trusted",
      allowWidgetImports: true,
    });

    expect(resolved.allowed).toBe(true);
    if (resolved.allowed) {
      expect(resolved.url).toBe("blob:widget-001");
      expect(resolved.entry.kind).toBe("compiled-widget");
    }
  });

  it("rejects widget imports when disabled", () => {
    const registry = new RuntimeModuleRegistry();
    registry.registerCompiledWidget(compiledWidget("widget-001"));

    const resolved = registry.resolve(widgetModuleSpecifier("widget-001"), {
      messageId: "widget-002",
      trustLevel: "trusted",
      allowWidgetImports: false,
    });

    expect(resolved.allowed).toBe(false);
  });

  it("rejects self imports", () => {
    const registry = new RuntimeModuleRegistry();
    registry.registerCompiledWidget(compiledWidget("widget-001"));

    const resolved = registry.resolve(widgetModuleSpecifier("widget-001"), {
      messageId: "widget-001",
      trustLevel: "trusted",
      allowWidgetImports: true,
    });

    expect(resolved.allowed).toBe(false);
    if (!resolved.allowed) {
      expect(resolved.reason).toContain("cannot import itself");
    }
  });

  it("rejects import cycles", () => {
    const registry = new RuntimeModuleRegistry();
    registry.registerCompiledWidget(compiledWidget("widget-a"));
    registry.registerCompiledWidget(compiledWidget("widget-b"));
    registry.setWidgetDependencies("widget-b", [registry.get(widgetModuleSpecifier("widget-a"))!]);

    const resolved = registry.resolve(widgetModuleSpecifier("widget-b"), {
      messageId: "widget-a",
      trustLevel: "trusted",
      allowWidgetImports: true,
    });

    expect(resolved.allowed).toBe(false);
    if (!resolved.allowed) {
      expect(resolved.reason).toContain("Import cycle rejected");
    }
  });
});
