import type React from "react";
import type { WidgetHostContext, WidgetRuntimePolicy, WidgetTrustLevel } from "./types";

declare global {
  interface Window {
    __LIVE_WIDGET_HOST__?: WidgetHostContext;
  }
}

export const WIDGET_HOST_KEY = "__LIVE_WIDGET_HOST__" as const;

const DEFAULT_TRUST_LEVEL: WidgetTrustLevel = "trusted";

export function installHostGlobals(context: WidgetHostContext): void {
  if (typeof window === "undefined") {
    return;
  }

  window.__LIVE_WIDGET_HOST__ = {
    React: context.React,
    UI: context.UI,
    allowedHelpers: context.allowedHelpers,
  };
}

export function getHostPolicy(widgetRuntime?: WidgetRuntimePolicy): WidgetRuntimePolicy {
  return {
    trustLevel: widgetRuntime?.trustLevel ?? DEFAULT_TRUST_LEVEL,
    allowlistMode: widgetRuntime?.allowlistMode ?? "strict",
    permittedApis: widgetRuntime?.permittedApis ?? ["React", "useState", "useEffect", "useMemo", "useCallback", "useRef"],
    sourceHash: widgetRuntime?.sourceHash,
  };
}

export function getHostReact(): typeof React | undefined {
  return window.__LIVE_WIDGET_HOST__?.React as typeof React | undefined;
}
