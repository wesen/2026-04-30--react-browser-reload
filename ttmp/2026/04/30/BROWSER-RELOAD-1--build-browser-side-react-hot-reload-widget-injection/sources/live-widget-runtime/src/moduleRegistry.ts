import type { WidgetHostContext, WidgetTrustLevel } from "./types";

export type RuntimeModuleKind = "base" | "helper" | "compiled-widget" | "external-url";

export type RuntimeModuleEntry = {
  specifier: string;
  url: string;
  kind: RuntimeModuleKind;
  trustLevel: WidgetTrustLevel;
  ownerMessageId?: string;
  version?: string;
  sourceHash?: string;
  exports?: string[];
  createdAt: string;
  refCount: number;
  revokeOnCleanup: boolean;
};

export type ModuleResolution =
  | { allowed: true; entry: RuntimeModuleEntry; url: string }
  | { allowed: false; reason: string };

export type ImportResolutionContext = {
  messageId: string;
  trustLevel: WidgetTrustLevel;
  allowWidgetImports?: boolean;
};

const BASE_WIDGET_EXPORTS = [
  "Card",
  "Button",
  "Stack",
  "Badge",
  "Alert",
] as const;

const CHART_WIDGET_EXPORTS = [
  "MetricGrid",
  "Sparkline",
] as const;

export class RuntimeModuleRegistry {
  private entries = new Map<string, RuntimeModuleEntry>();
  private importsByWidget = new Map<string, Set<string>>();
  private importersByWidget = new Map<string, Set<string>>();

  register(entry: RuntimeModuleEntry): void {
    const previous = this.entries.get(entry.specifier);
    if (previous?.revokeOnCleanup) {
      URL.revokeObjectURL(previous.url);
    }
    this.entries.set(entry.specifier, entry);
  }

  has(specifier: string): boolean {
    return this.entries.has(specifier);
  }

  get(specifier: string): RuntimeModuleEntry | undefined {
    return this.entries.get(specifier);
  }

  unregister(specifier: string, options: { revoke?: boolean } = {}): void {
    const entry = this.entries.get(specifier);
    if (entry && options.revoke && entry.revokeOnCleanup) {
      URL.revokeObjectURL(entry.url);
    }
    this.entries.delete(specifier);
  }

  registerCompiledWidget(entry: Omit<RuntimeModuleEntry, "kind" | "specifier"> & { ownerMessageId: string }): void {
    this.register({
      ...entry,
      specifier: widgetModuleSpecifier(entry.ownerMessageId),
      kind: "compiled-widget",
    });
  }

  setWidgetDependencies(widgetId: string, dependencies: RuntimeModuleEntry[]): void {
    const previous = this.importsByWidget.get(widgetId) ?? new Set<string>();
    for (const dependencyId of previous) {
      const importers = this.importersByWidget.get(dependencyId);
      importers?.delete(widgetId);
      if (importers?.size === 0) {
        this.importersByWidget.delete(dependencyId);
      }
    }

    const next = new Set(
      dependencies
        .filter((dependency) => dependency.kind === "compiled-widget" && dependency.ownerMessageId)
        .map((dependency) => dependency.ownerMessageId as string),
    );

    this.importsByWidget.set(widgetId, next);
    for (const dependencyId of next) {
      const importers = this.importersByWidget.get(dependencyId) ?? new Set<string>();
      importers.add(widgetId);
      this.importersByWidget.set(dependencyId, importers);
    }
  }

  getWidgetDependencies(widgetId: string): string[] {
    return [...(this.importsByWidget.get(widgetId) ?? [])];
  }

  getWidgetImporters(widgetId: string): string[] {
    return [...(this.importersByWidget.get(widgetId) ?? [])];
  }

  wouldCreateCycle(fromWidgetId: string, toWidgetId: string): boolean {
    const seen = new Set<string>();
    const stack = [toWidgetId];

    while (stack.length > 0) {
      const current = stack.pop();
      if (!current) {
        continue;
      }
      if (current === fromWidgetId) {
        return true;
      }
      if (seen.has(current)) {
        continue;
      }
      seen.add(current);
      for (const next of this.importsByWidget.get(current) ?? []) {
        stack.push(next);
      }
    }

    return false;
  }

  resolve(specifier: string, context: ImportResolutionContext): ModuleResolution {
    const entry = this.entries.get(specifier);
    if (!entry) {
      return {
        allowed: false,
        reason: `Unknown live widget module: ${specifier}`,
      };
    }

    if (context.trustLevel === "trusted" && entry.trustLevel !== "trusted") {
      return {
        allowed: false,
        reason: `Trusted inline widget cannot import ${entry.trustLevel} module: ${specifier}`,
      };
    }

    if (entry.kind === "compiled-widget") {
      if (!context.allowWidgetImports) {
        return {
          allowed: false,
          reason: `Widget-to-widget imports are disabled for this compile: ${specifier}`,
        };
      }

      if (entry.ownerMessageId === context.messageId) {
        return {
          allowed: false,
          reason: `Widget cannot import itself: ${specifier}`,
        };
      }

      if (entry.ownerMessageId && this.wouldCreateCycle(context.messageId, entry.ownerMessageId)) {
        return {
          allowed: false,
          reason: `Import cycle rejected: ${context.messageId} -> ${entry.ownerMessageId}`,
        };
      }
    }

    return { allowed: true, entry, url: entry.url };
  }

  dispose(): void {
    for (const entry of this.entries.values()) {
      if (entry.revokeOnCleanup) {
        URL.revokeObjectURL(entry.url);
      }
    }
    this.entries.clear();
  }
}

export function widgetModuleSpecifier(messageId: string): string {
  return `@live/widgets/${messageId}`;
}

export const defaultRuntimeModuleRegistry = new RuntimeModuleRegistry();

export function installBaseWidgetModules(
  registry: RuntimeModuleRegistry,
  _host: WidgetHostContext,
): void {
  if (!registry.has("@live/base")) {
    const moduleSource = `
const host = window.__LIVE_WIDGET_HOST__ || {};
const UI = host.UI || {};
export const Card = UI.Card;
export const Button = UI.Button;
export const Stack = UI.Stack;
export const Badge = UI.Badge;
export const Alert = UI.Alert;
export default { Card, Button, Stack, Badge, Alert };
`;

    const url = URL.createObjectURL(new Blob([moduleSource], { type: "text/javascript" }));
    registry.register({
      specifier: "@live/base",
      url,
      kind: "base",
      trustLevel: "trusted",
      exports: [...BASE_WIDGET_EXPORTS],
      createdAt: new Date().toISOString(),
      refCount: Number.POSITIVE_INFINITY,
      revokeOnCleanup: true,
    });
  }

  if (!registry.has("@live/charts")) {
    const chartsSource = `
const host = window.__LIVE_WIDGET_HOST__ || {};
const UI = host.UI || {};
export const MetricGrid = UI.MetricGrid;
export const Sparkline = UI.Sparkline;
export default { MetricGrid, Sparkline };
`;

    const url = URL.createObjectURL(new Blob([chartsSource], { type: "text/javascript" }));
    registry.register({
      specifier: "@live/charts",
      url,
      kind: "base",
      trustLevel: "trusted",
      exports: [...CHART_WIDGET_EXPORTS],
      createdAt: new Date().toISOString(),
      refCount: Number.POSITIVE_INFINITY,
      revokeOnCleanup: true,
    });
  }
}
