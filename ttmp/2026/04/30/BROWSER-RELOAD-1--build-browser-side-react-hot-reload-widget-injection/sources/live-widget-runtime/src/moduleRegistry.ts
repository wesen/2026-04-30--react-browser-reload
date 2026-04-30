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

    if (entry.kind === "compiled-widget" && !context.allowWidgetImports) {
      return {
        allowed: false,
        reason: `Widget-to-widget imports are disabled for this compile: ${specifier}`,
      };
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
