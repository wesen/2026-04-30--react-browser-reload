---
Title: Browser-side Live Widget Injection Guide for Interns
Ticket: BROWSER-RELOAD-1
Status: active
Topics:
  - chat
  - frontend
  - react
  - hot-reload
  - security
DocType: reference
Intent: long-term
Owners: [manuel]
RelatedFiles:
  - ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/design-doc/01-browser-side-react-widget-hot-reload-architecture.md
ExternalSources: []
Summary: >
  Practical onboarding reference for building a browser-side TSX widget pipeline: compile in-browser,
  load through blob ESM imports, support reload, and stay secure.
LastUpdated: 2026-04-30T16:03:00.000000000-04:00
WhatFor: "Hands-on implementation reference for a new engineer"
WhenToUse: "Use when implementing browser widget injection and live reload behavior for chat timelines"
---

# Browser-side Live Widget Injection Guide for Interns

## Goal

Build a runtime path that accepts TSX text from a model or user, compiles it in-browser, loads it as a component, and renders it inside a chat timeline message. Then add hot-reload by recompiling and swapping component on every source change.

## Context

You are not building Vite HMR. You are building a mini runtime module system in your app.

Assume a React app already has:
- a chat message list,
- React component rendering,
- state management for message history,
- existing CI/build and code style.

The widget runtime is a **separate subsystem** with explicit boundaries.

## System architecture (what to understand first)

```mermaid
graph LR
  A[Incoming message object] --> B{Message type?}
  B -->|text| T[Regular renderer]
  B -->|widget| C[WidgetMessage wrapper]
  C --> D[liveWidgetRuntime.compileLiveWidget]
  D --> E[esbuild-wasm transform(tsx)
  ]
  E --> F[Blob URL]
  F --> G[Dynamic import(url)]
  G --> H{default export exists?}
  H -->|yes| I[Widget component]
  H -->|no| J[Compile/render error]
  I --> K[Render inside timeline]
  K --> L[Reload if source changes]
  L --> D
```

### Why this model

- **No Vite assumptions**: no module graph, no HMR server.
- **Runtime owned**: app controls compile, imports, lifetime.
- **Reset-safe**: each new source gets a new blob module URL, and old URLs are revoked.

## File map (for your first pass)

| File | Responsibility |
|---|---|
| `web/src/features/chat/types/message.ts` | Add `ChatMessage` widget variant and source fields |
| `web/src/lib/live-widgets/liveWidgetRuntime.ts` | Compile + dynamic import + URL cache |
| `web/src/lib/live-widgets/WidgetMessage.tsx` | Load component and render with loading/error states |
| `web/src/lib/live-widgets/WidgetErrorBoundary.tsx` | Catch widget crashes |
| `web/src/features/chat/components/ChatMessageItem.tsx` | Branch between text vs widget renderer |
| `web/src/lib/live-widgets/importPolicy.ts` | Import policy and host API exposure |
| `web/src/lib/live-widgets/__tests__/runtime.test.ts` | Unit tests for compile pipeline and failures |

## Quick Reference

### 1) Minimal message contract

```ts
export type ChatMessage = {
  id: string;
  type: "text" | "widget";
  text?: string;
  source?: string;
  widgetVersion?: number;
  widgetRuntime?: {
    trustLevel: "trusted" | "untrusted";
    sourceHash: string;
  };
};
```

### 2) Runtime API

```ts
export async function initLiveWidgetRuntime(): Promise<void>;
export async function compileLiveWidget(
  messageId: string,
  source: string,
): Promise<React.ComponentType<Record<string, unknown>>>;
```

### 3) Host contract injected into widget scope

```ts
(window as any).__LIVE_WIDGET_HOST__ = {
  React,
  Hooks,       // optional curated helper object
  UI: {
    Button,
    Card,
    Alert,
    Table,
  },
};
```

### 4) Error contract

```ts
type WidgetRenderState =
  | { kind: "loading" }
  | { kind: "ready"; component: React.ComponentType<any> }
  | { kind: "error"; error: string };
```

### 5) Pseudocode for hot reload

```ts
useEffect(() => {
  let cancelled = false;
  compileLiveWidget(message.id, message.source || "").then((Comp) => {
    if (cancelled) return;
    setComp(() => Comp);
    setVersion((v) => v + 1);
    setError(null);
  }).catch((err) => {
    if (cancelled) return;
    setError(String(err));
  });

  return () => { cancelled = true; };
}, [message.id, sourceHash]);
```

## API references you should know

- `esbuild.initialize({ wasmURL })` — one-time setup for esbuild-wasm.
- `esbuild.transform(source, opts)` — compile TSX -> JS ESM.
- `URL.createObjectURL()` — create in-memory module URL.
- `URL.revokeObjectURL(url)` — prevent leaks when recompiling.
- `import(/* @vite-ignore */ blobUrl)` — dynamic import of generated module.
- `React` shared instance injection to avoid duplicate React copies.

## Security defaults (follow this now)

- Start with `strict` import mode: disallow `import "react-router"`/`import "lodash"` style bare imports.
- Only expose `React` and controlled primitives in `__LIVE_WIDGET_HOST__`.
- Add compile-level guardrails for suspicious syntax patterns.
- Add `WidgetErrorBoundary` around every widget render.
- Add an iframe fallback path for untrusted widgets before production launch.

## Step-by-step implementation checklist

1. **Define message schema**
   - Add `type: "widget"` and fields for source/hash/version.
2. **Build runtime bootstrap**
   - Initialize esbuild once and set shared React host.
3. **Implement compile + import helper**
   - Handle syntax/import failures gracefully.
4. **Render widget messages**
   - Add `WidgetMessage` component with loading/error states.
5. **Wire into timeline**
   - Branch by `message.type` and render widget wrapper.
6. **Add reload behavior**
   - Recompile when `source` changes.
   - Revoke old blob URLs.
7. **Implement import policy**
   - Strict deny first, allowlist second.
8. **Add security path for untrusted widgets**
   - iframe-based runtime behind flag.
9. **Add tests + telemetry**
   - Compile failures, import rejections, successful reload, memory leak checks.

## Review checklist (for new intern)

- [ ] Are all compiled modules loaded from blob URLs only?
- [ ] Is React shared from host for all widget execution?
- [ ] Does failed compile show a user-readable error and keep chat stable?
- [ ] Are old blob URLs revoked in all update paths?
- [ ] Is import behavior safe by default?
- [ ] Is there a documented path for untrusted code execution?

## Usage examples

### Example source that should render

```tsx
export default function CounterWidget() {
  const [count, setCount] = React.useState(0);
  return (
    <div style={{ border: "1px solid #ddd", padding: 12, borderRadius: 8 }}>
      <strong>Live widget</strong>
      <p>Count: {count}</p>
      <button onClick={() => setCount(count + 1)}>Increment</button>
    </div>
  );
}
```

### Example failure case to handle

```tsx
export default function Broken() {
  return <div>{missingVar.toString()}</div>;
}
```
Expected: no full app crash; `WidgetErrorBoundary` should render a local error message card.

## Implementation file map (draft code package)

- `sources/live-widget-runtime/src/types.ts`
- `sources/live-widget-runtime/src/host.ts`
- `sources/live-widget-runtime/src/importPolicy.ts`
- `sources/live-widget-runtime/src/liveWidgetRuntime.ts`
- `sources/live-widget-runtime/src/WidgetMessage.tsx`
- `sources/live-widget-runtime/src/WidgetErrorBoundary.tsx`
- `sources/live-widget-runtime/src/UntrustedWidgetFrame.tsx`
- `sources/live-widget-runtime/src/security.ts`
- `sources/live-widget-runtime/src/chatMessage.ts`
- `sources/live-widget-runtime/src/testHarness.tsx`

## Related

- `design-doc/01-browser-side-react-widget-hot-reload-architecture.md` (rationale + decision log)
- Attached research notes in prompt (Vite vs in-browser blob module flow)
- `reference/03-live-widget-runtime-notes.md` (implementation status notes)
