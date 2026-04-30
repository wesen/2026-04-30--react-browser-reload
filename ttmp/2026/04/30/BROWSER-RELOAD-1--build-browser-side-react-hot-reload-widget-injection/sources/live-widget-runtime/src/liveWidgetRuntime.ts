import React from "react";
import * as esbuild from "esbuild-wasm";
import { validateAndRewriteImports } from "./importPolicy";
import type { ChatMessage, CompileOptions, CompiledWidgetModule, WidgetHostContext } from "./types";
import { getHostPolicy, installHostGlobals } from "./host";
import { defaultRuntimeModuleRegistry, installBaseWidgetModules, type RuntimeModuleEntry } from "./moduleRegistry";

// Singleton state for runtime initialization and module lifecycle.
type CompiledEntry = {
  moduleUrl: string;
  sourceHash: string;
  component: React.ComponentType<Record<string, unknown>>;
  compiledAt: string;
  dependencies: RuntimeModuleEntry[];
};

let initialized = false;
let initializePromise: Promise<void> | null = null;
const compiledById = new Map<string, CompiledEntry>();

function hashSource(source: string): string {
  let hash = 0;
  for (let i = 0; i < source.length; i += 1) {
    hash = (hash * 31 + source.charCodeAt(i)) % 2147483647;
  }
  return `h${Math.abs(hash).toString(16)}`;
}

export async function initLiveWidgetRuntime(hostContext: WidgetHostContext): Promise<void> {
  installHostGlobals(hostContext);
  installBaseWidgetModules(defaultRuntimeModuleRegistry, hostContext);

  if (!initialized) {
    initializePromise ??= esbuild.initialize({
      wasmURL: "/esbuild.wasm",
      // Keep init simple and defer diagnostics to compile step.
    }).then(() => {
      initialized = true;
    });

    await initializePromise;
  }
}

export async function compileLiveWidget(
  message: Pick<ChatMessage, "id" | "source" | "widgetRuntime">,
  options: CompileOptions,
): Promise<CompiledWidgetModule> {
  if (!message.source) {
    throw new Error("Widget message missing source payload.");
  }

  const hostPolicy = getHostPolicy({
    trustLevel: message.widgetRuntime?.trustLevel ?? "trusted",
    allowlistMode: options.allowlistMode ?? message.widgetRuntime?.allowlistMode ?? "strict",
    permittedApis: message.widgetRuntime?.permittedApis ?? [
      "React",
      "useState",
      "useEffect",
      "useMemo",
      "useCallback",
      "useRef",
    ],
  });
  const host = options.host;

  await initLiveWidgetRuntime(host);
  const registry = options.registry ?? defaultRuntimeModuleRegistry;
  installBaseWidgetModules(registry, host);

  const sourceHash = `${hashSource(message.source)}:${options.allowlistMode ?? "strict"}`;
  const importResult = await validateAndRewriteImports(message.source, {
    mode: hostPolicy.allowlistMode,
    messageId: message.id,
    trustLevel: hostPolicy.trustLevel,
    registry,
    allowWidgetImports: options.allowWidgetImports ?? false,
  });
  const rewrittenSource = importResult.source;

  const wrappedSource = [
    `const React = window.__LIVE_WIDGET_HOST__.React;`,
    `const { useState, useEffect, useMemo, useCallback, useRef, Fragment } = React;`,
    `const { UI, allowedHelpers } = window.__LIVE_WIDGET_HOST__;`,
    rewrittenSource,
  ].join("\n");

  const result = await esbuild.transform(wrappedSource, {
    loader: "tsx",
    format: "esm",
    target: "es2020",
    jsx: "transform",
    jsxFactory: "React.createElement",
    jsxFragment: "React.Fragment",
    sourcemap: options.sourceMap ? "inline" : false,
  });

  const blob = new Blob([
    result.code,
    `\n//# sourceURL=live-widget-${message.id}-${sourceHash}.tsx`,
  ], { type: "text/javascript" });

  const moduleUrl = URL.createObjectURL(blob);

  try {
    const mod = await import(/* @vite-ignore */ moduleUrl);

    if (typeof mod.default !== "function") {
      URL.revokeObjectURL(moduleUrl);
      throw new Error("Widget must export a default React component function.");
    }

    const previous = compiledById.get(message.id);
    if (previous) {
      URL.revokeObjectURL(previous.moduleUrl);
    }

    const entry: CompiledEntry = {
      moduleUrl,
      sourceHash,
      component: mod.default as React.ComponentType<Record<string, unknown>>,
      compiledAt: new Date().toISOString(),
      dependencies: importResult.dependencies,
    };

    compiledById.set(message.id, entry);
    registry.registerCompiledWidget({
      url: moduleUrl,
      trustLevel: hostPolicy.trustLevel,
      ownerMessageId: message.id,
      sourceHash,
      createdAt: entry.compiledAt,
      refCount: 1,
      revokeOnCleanup: false,
    });
    registry.setWidgetDependencies(message.id, importResult.dependencies);

    return {
      id: message.id,
      messageId: message.id,
      sourceHash,
      component: entry.component,
      moduleUrl,
      compiledAt: entry.compiledAt,
    };
  } catch (error) {
    URL.revokeObjectURL(moduleUrl);

    // Preserve old module on failed reload to avoid breaking existing timeline messages.
    const previous = compiledById.get(message.id);
    if (!previous) {
      throw error instanceof Error ? error : new Error(String(error));
    }

    return {
      id: message.id,
      messageId: message.id,
      sourceHash,
      component: previous.component,
      moduleUrl: previous.moduleUrl,
      compiledAt: previous.compiledAt,
    };
  }
}

export async function cleanupWidgetRuntime(messageId: string): Promise<void> {
  const previous = compiledById.get(messageId);
  if (previous) {
    URL.revokeObjectURL(previous.moduleUrl);
    compiledById.delete(messageId);
    defaultRuntimeModuleRegistry.unregister(`@live/widgets/${messageId}`);
    defaultRuntimeModuleRegistry.setWidgetDependencies(messageId, []);
  }
}
