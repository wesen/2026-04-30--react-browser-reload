---
Title: Browser-side React widget hot reload architecture
Ticket: BROWSER-RELOAD-1
Status: active
Topics:
  - chat
  - frontend
  - react
  - hot-reload
  - security
DocType: design-doc
Intent: long-term
Owners: [manuel]
RelatedFiles:
  - ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/index.md
  - ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/reference/01-browser-side-live-widget-injection-guide-for-interns.md
  - ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/reference/02-diary.md
ExternalSources: []
Summary: >
  Build a browser-runtime widget injection path that compiles TSX/JSX in the browser,
  loads the compiled module via Blob+dynamic import, renders it as a chat-message widget,
  and supports hot-reload by re-compiling and replacing component references.
LastUpdated: 2026-04-30T16:01:00.000000000-04:00
WhatFor: "Design and implementation planning for a browser-side widget injection system"
WhenToUse: "Use this when implementing a live TSX/React widget execution model inside chat timelines."
---

# Browser-side React widget hot reload architecture

## Executive Summary

This ticket introduces a **browser-side TSX widget runtime** for chat messages that are authored dynamically by users or the model. It does **not** use Vite HMR directly. Instead, it compiles user/model source at runtime, converts it to ESM, loads it through a `blob:` URL, and mounts the default React export as a message renderer.

The architecture must explicitly manage:
- compilation sandbox choices,
- React instance identity,
- dynamic imports and module lifecycle,
- reload semantics,
- and a security model that does not expose the app’s privileges by default.

## Problem Statement

The chatbot currently stores/display messages as plain text or fixed component types.
The requested feature is to support TSX snippets produced at runtime (e.g., model-authored)
and render them in the timeline. Naively using Vite HMR is incorrect because:
- Vite HMR requires Vite dev-server/module-graph (`import.meta.hot`) assumptions,
- toolchain wiring is for bundler-integrated source files,
- it is not suitable for arbitrary blobs authored at runtime.

Thus, we need a **runtime module loader + compiler pipeline** that works inside a production-like browser tab.

## Current-State Constraints (for this ticket)

Repository currently has no widget runtime implementation, so this is a **design-first buildout**:
- No existing runtime module cache strategy,
- No existing untrusted execution boundaries,
- No `Blob`-based ESM module loading for user-generated components,
- No timeline-aware render strategy for a `widget` message type.

We will introduce a new runtime subsystem and message contract that can coexist with existing chat message handling.

## Proposed Solution

### High-level data flow

```mermaid
flowchart TD
    A[User/model emits widget message source string] --> B[Message adapter normalizes to MessageEntry]
    B --> C[WidgetRuntime.compile(source, id)]
    C --> D[esbuild-wasm transform (tsx -> ESM)]
    D --> E[Create Blob URL]
    E --> F[dynamic import(blobUrl)]
    F --> G[Extract default export as React component]
    G --> H[Timeline renderer mounts component]
    I[source edits] --> J[recompile + replace module URL]
    J --> H
    H --> K[ErrorBoundary + logs + telemetry]
```

### Key design principle

The host app and runtime share a single React package through a controlled global to avoid invalid hook call errors. The runtime injects `window.__LIVE_WIDGET_HOST__ = { React, ... }` and prepends this binding into the transpiled source.

### Message schema

```ts
type ChatMessageType = "text" | "widget";

type WidgetHostProps = {
  allowlistMode: "strict" | "dev";
  hostVersion: string;
  permittedApis: string[];
};

type ChatMessage = {
  id: string;
  type: ChatMessageType;
  text?: string;
  source?: string;      // TSX source for widget type
  props?: Record<string, unknown>; // Optional widget props
  widget?: {
    runtime: WidgetHostProps;
    version: number;
    createdAt: string;
  };
};
```

### Module layout (proposed)

- `web/src/features/chat/types/message.ts` 
  - defines `ChatMessage` variants including `type: "widget"`
- `web/src/lib/live-widgets/liveWidgetRuntime.ts`
  - compile, cache, import, and module cleanup utilities
- `web/src/lib/live-widgets/WidgetMessage.tsx`
  - wrapper component to load and render compiled widget component
- `web/src/lib/live-widgets/WidgetErrorBoundary.tsx`
  - catches compile/render errors safely in UI
- `web/src/features/chat/components/ChatMessageItem.tsx`
  - dispatches widget/text rendering path by message type
- `web/src/lib/live-widgets/importPolicy.ts`
  - enforces allowed imports / host API exposure
- `web/src/lib/live-widgets/types.ts`
  - public interfaces used by runtime and host code

## Runtime API contract

### `initLiveWidgetRuntime(): Promise<void>`

Purpose:
- lazily load and initialize the transpiler runtime,
- install host globals (`window.__LIVE_WIDGET_HOST__`),
- initialize memory maps and error hooks.

### `compileLiveWidget(id: string, source: string, opts?: CompileOptions): Promise<CompiledWidgetModule>`

```ts
export type CompileOptions = {
  allowDevImports?: boolean;
  sourceMap?: boolean;
  jsxFactory?: "React.createElement" | string;
  jsxFragment?: "React.Fragment" | string;
  host: WidgetHostConfig;
};

export type CompiledWidgetModule = {
  id: string;
  moduleUrl: string;
  defaultExport: React.ComponentType<Record<string, unknown>>;
  sourceHash: string;
  compiledAt: string;
};
```

### Pseudocode

```ts
async function compileLiveWidget(id, source) {
  await initLiveWidgetRuntime();
  const sanitized = sanitizeImports(source);   // denylist/allowlist step
  const wrapped = applyHostPrelude(sanitized); // React hooks, host API aliases

  const out = await esbuild.transform(wrapped, {
    loader: "tsx",
    format: "esm",
    target: "es2020",
    jsx: "transform",
  });

  const url = URL.createObjectURL(new Blob([out.code], {type: "text/javascript"}));
  const mod = await import(/* @vite-ignore */ url);

  if (!mod.default || typeof mod.default !== "function") {
    throw new Error("Default export must be a React component");
  }

  swapModuleCache(id, url, mod.default);
  return { id, moduleUrl: url, defaultExport: mod.default, sourceHash: hash(source), compiledAt: new Date() };
}
```

## Design decisions

### Decision 1: Browser compilation with esbuild-wasm

Chosen because it can transform TSX/JSX in-browser and return JavaScript for direct import. Babel standalone is acceptable for prototyping, but esbuild-wasm is generally faster and aligns with your provided architecture sketch.

### Decision 2: Blob URLs + dynamic import

This decouples runtime from app bundler internals and avoids Vite graph assumptions. We cannot rely on `import.meta.hot` because this code did not originate as modules in the Vite dependency graph.

### Decision 3: Strict import policy by default

We start with **no arbitrary bare imports** and an allowlist of approved host APIs (`React`, `ui`, approved primitives). This addresses:
- unpredictable CDN behavior,
- cache poisoning from unreviewed dependencies,
- bundle/runtime unpredictability.

### Decision 4: State behavior on reload

A new blob import usually remounts component and clears local hook state. Preserve state only via explicit widget-scoped store if needed.

### Decision 5: Security-first split

Trusted widgets (internal dashboards) may run inline in host tree.
Untrusted/model widgets run in an iframe sandbox path with message bridge (deferred implementation behind a flag):
- `sandbox="allow-scripts"` + no `allow-same-origin` for isolation,
- `postMessage` protocol for widget props/events.

## Alternatives considered

1. **True Vite HMR integration**
   - Rejected because Vite HMR is module graph/server-centered and not designed for arbitrary runtime-authored modules.
2. **Server-side compilation + signed module URLs only**
   - Strong security and consistency, but adds round trip latency and infra load.
   - Candidate for phase 2/3 if untrusted widget demand grows.
3. **`new Function` / `eval` of transpiled source**
   - Reject due CSP and security posture; also degrades debuggability.
4. **Allow arbitrary imports by default**
   - Too permissive for initial release; would likely require deep CSP/import-map controls anyway.

## Implementation plan

### Phase 0: Foundations
- Add shared types and message schema.
- Add runtime directory and minimal compile pipeline.
- Add a dedicated runtime cache map.
- Add compile error handling + telemetry logs.

### Phase 1: Happy path MVP
- Implement `compileLiveWidget` using `esbuild-wasm` and strict host globals.
- Add `<WidgetMessage />` with error/loading states.
- Render `widget` messages in chat timeline via `ChatMessageItem` branch.
- Add unit tests for:
  - default-export validation,
  - invalid syntax handling,
  - import policy rejection,
  - cache URL swap behavior.

### Phase 2: HMR-like behavior
- Detect source edits by `messageId + sourceHash` and trigger recompile.
- On success, replace module and bump render key.
- Revoke old blob URLs to prevent memory leak.

### Phase 3: Security and operations hardening
- Add `WidgetErrorBoundary` wrapper.
- Add telemetry + rate limits for compile calls.
- Add CSP checks and policy for `wasm-unsafe-eval` when needed.
- Add untrusted iframe execution path behind feature flag.

### Phase 4: Delivery readiness
- Add playground scenario scripts,
- docs + onboarding guide,
- release checklist and docs validation run.

## API references

### Browser runtime internals
- `esbuild.initialize({ wasmURL })`
- `esbuild.transform(code, transformOpts)`
- `URL.createObjectURL(new Blob([js], { type: "text/javascript" }))`
- `import(/* @vite-ignore */ url)`
- `URL.revokeObjectURL(url)`

### React integration points
- `React.ComponentType` for widget contracts,
- `React.memo`/keyed remount for version-based reload,
- `useEffect` cancellation and `ErrorBoundary` fallback.

### Security references
- CSP considerations for `script-src`, `wasm-unsafe-eval`,
- MDN for dynamic import and iframe sandbox behaviors.

## Error handling strategy

- Syntax errors from transform return human-readable compile messages.
- Runtime throw inside render should be captured by `WidgetErrorBoundary` and rendered as `widget-error` message.
- Failed re-compilation should preserve old widget until replacement succeeds (optional rollout strategy).

## Open questions

- Should widget source live in DB/plain JSON as raw TSX or be pre-sanitized on save?
- Is iframe isolation required for all model-generated widgets from day 1 or delayed?
- What is acceptable maximum transpile size/per-message time budget?
- Do we need widget source signing/verification for enterprise trust boundaries?

## References

- Vite HMR is not native for arbitrary runtime blobs: https://vite.dev/guide/features
- Babel standalone for in-browser transpilation: https://babeljs.io/docs/babel/standalone
- React hook identity warnings: https://legacy.reactjs.org/warnings/invalid-hook-call-warning.html
- MDN dynamic import: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/import
- MDN CSP: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src
- MDN iframe sandbox: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe