import type React from "react";
import type { RuntimeModuleRegistry } from "./moduleRegistry";

export type WidgetMessageType = "text" | "widget";

export type WidgetTrustLevel = "trusted" | "untrusted";

export type ImportPolicyMode = "strict" | "allowlist";

export type WidgetRuntimePolicy = {
  trustLevel: WidgetTrustLevel;
  allowlistMode: ImportPolicyMode;
  permittedApis: string[];
  sourceHash?: string;
};

export type ChatMessage = {
  id: string;
  type: WidgetMessageType;
  text?: string;
  source?: string;
  props?: Record<string, unknown>;
  widgetRuntime?: WidgetRuntimePolicy;
};

export type CompiledWidgetModule = {
  id: string;
  messageId: string;
  sourceHash: string;
  component: React.ComponentType<Record<string, unknown>>;
  moduleUrl: string;
  compiledAt: string;
};

export type CompileOptions = {
  host: WidgetHostContext;
  sourceMap?: boolean;
  filename?: string;
  allowlistMode?: ImportPolicyMode;
  registry?: RuntimeModuleRegistry;
  allowWidgetImports?: boolean;
};

export type WidgetHostContext = {
  React: typeof React;
  UI?: Record<string, unknown>;
  allowedHelpers?: Record<string, (...args: never[]) => unknown>;
};
