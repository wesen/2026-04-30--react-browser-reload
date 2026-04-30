---
Title: Live Widget Runtime Implementation Notes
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
  - ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/liveWidgetRuntime.ts
  - ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/WidgetMessage.tsx
  - ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/WidgetErrorBoundary.tsx
  - ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/importPolicy.ts
  - ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/host.ts
  - ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/chatMessage.ts
ExternalSources: []
Summary: >
  Concrete notes and file map for the first implementation draft of browser-side widget runtime.
LastUpdated: 2026-04-30T16:20:00.000000000-04:00
WhatFor: "Developer handoff and implementation reference"
WhenToUse: "Consult while implementing or reviewing the runtime package in this ticket."
---

# Live Widget Runtime Implementation Notes

This document maps the source implementation back to the task list and describes what is already implemented vs remaining follow-ups.

## Implemented in this iteration

- Type contracts and message schema in `src/types.ts` and helpers in `src/chatMessage.ts`.
- Host registration in `src/host.ts` using `window.__LIVE_WIDGET_HOST__`.
- Transform+import runtime in `src/liveWidgetRuntime.ts`.
- Widget rendering lifecycle in `src/WidgetMessage.tsx`.
- Error isolation in `src/WidgetErrorBoundary.tsx`.
- Import policy guard in `src/importPolicy.ts`.

## Remaining within this ticket

- Add explicit import-mode allowlist test coverage and a deny-list test case.
- Add security hardening path (iframe wrapper + CSP check helper + config matrix).
- Add test harnesses for compile failure and hot-update behaviors.
- Validate integration in an actual app tree.

## Notes for intern implementation

- Keep host dependency explicit so every widget renders with the app's React instance.
- Revoke prior blob URLs on each successful recompile and cleanup to prevent memory bloat.
- If compile fails after edit, preserve prior component for the same message id where possible and surface source-linked error.