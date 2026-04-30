---
Title: Test and QA plan for browser-side widget runtime
Ticket: BROWSER-RELOAD-1
Status: active
Topics:
  - chat
  - frontend
  - react
  - hot-reload
  - security
DocType: playbook
Intent: long-term
Owners: [manuel]
RelatedFiles:
  - ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/liveWidgetRuntime.ts
  - ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/importPolicy.ts
  - ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/WidgetMessage.tsx
  - ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/UntrustedWidgetFrame.tsx
ExternalSources: []
Summary: >
  Concrete QA and test scenarios for compiling, rendering, error handling, reload, and security modes.
LastUpdated: 2026-04-30T16:25:00.000000000-04:00
WhatFor: "QA execution and future CI planning"
WhenToUse: "Use before merging runtime changes into product." 
---

# Test and QA plan for browser-side widget runtime

## Unit test targets (runtime layer)

- `compileLiveWidget` success path compiles valid TSX and returns default export.
- `compileLiveWidget` reject path when source omits default export.
- Strict import policy rejects bare imports.
- Allowlist mode rewrites only allowlisted modules.
- Recompile updates `sourceHash` and `compiledAt` for same message id.
- `cleanupWidgetRuntime` revokes blob URL and removes cache entry.

## Widget rendering targets

- `WidgetMessage` shows loading state then mounts component.
- On compile error shows error message and does not crash sibling timeline entries.
- On source change, component key changes (`id:version`) and update renders with new markup.
- `WidgetErrorBoundary` shows fallback text on render throw.

## Security/iframe targets

- Trusted mode: compiles and renders with shared React host.
- Untrusted mode: routes through `UntrustedWidgetFrame` instead of trusted path.
- CSP validation helper returns false when neither `unsafe-eval` nor `wasm-unsafe-eval` is declared.

## Manual QA checklist

1. Rapid edit loop (20 updates in <30s) does not leak blobs in DevTools (manual memory observation).
2. Network tab does not request unapproved third-party scripts in strict mode.
3. Import attempts for `react-router` fail with actionable message in strict mode and allowlist mode.
4. Runtime keeps previous widget visible when new source has syntax error (fallback message is acceptable if product chooses fail-open).

## Notes

No automated runtime tests are committed yet because no app test harness currently exists in this repository.
Given the repo scope, these tests are described for the consuming host app integration stage.