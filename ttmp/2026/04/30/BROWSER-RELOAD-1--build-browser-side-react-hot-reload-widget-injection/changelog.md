# Changelog

## 2026-04-30

Fixed localhost TSX parse errors by replacing `es-module-lexer` with TSX-aware `@babel/parser` import analysis; parser-backed rewriting now handles JSX/TypeScript source before esbuild transform.

### Related Files

- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/importParser.ts — Uses `@babel/parser` with JSX/TypeScript plugins and detects static/re-export/dynamic imports.
- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/package.json — Replaces `es-module-lexer` dependency with `@babel/parser`.

## 2026-04-30

Implemented MVP widget-to-widget imports by registering compiled widgets as `@live/widgets/<message-id>`, enabling trusted widgets to import previous compiled widget modules, and adding dependency graph/self-import/cycle-detection tests.

### Related Files

- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/moduleRegistry.ts — Adds compiled widget registration, dependency graph, self-import rejection, and cycle detection.
- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/liveWidgetRuntime.ts — Registers successful compiled widgets as importable runtime modules.
- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/WidgetMessage.tsx — Enables widget imports during demo compile path.
- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/moduleRegistry.test.ts — Covers compiled widget resolution, disabled imports, self imports, and cycles.

## 2026-04-30

Replaced MVP regex import rewriting with parser-backed `es-module-lexer` import analysis, made import rewriting async, and added Vitest coverage for named, multiline, namespace, side-effect, re-export, comment, unknown, and dynamic-import cases.

### Related Files

- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/importParser.ts — New parser-backed import locator using `es-module-lexer`.
- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/importPolicy.ts — Rewrites parser-located specifier ranges through the runtime registry.
- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/importPolicy.test.ts — Unit coverage for supported and rejected import forms.
- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/liveWidgetRuntime.ts — Compile path now awaits async import rewriting.

## 2026-04-30

Added `@live/charts` as a second virtual module and moved `MetricGrid`/`Sparkline` imports out of `@live/base`, validating that one widget can import from multiple approved runtime modules.

### Related Files

- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/moduleRegistry.ts — Registers both `@live/base` and `@live/charts` facade modules.
- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/demo/src/main.tsx — Imported-base sample now imports layout controls from `@live/base` and `MetricGrid` from `@live/charts`.
- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/server/main.go — Seeded widget source now demonstrates multiple virtual imports.

## 2026-04-30

Implemented MVP importable base widget support: added `RuntimeModuleRegistry`, registered `@live/base` as a host-UI facade blob module, rewrote approved imports to blob URLs, fixed concurrent esbuild initialization, and added an imported-base demo widget.

### Related Files

- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/moduleRegistry.ts — Runtime module registry and `@live/base` facade module registration.
- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/importPolicy.ts — Import rewriting now resolves registered live widget modules.
- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/liveWidgetRuntime.ts — Compile path now installs base modules, records dependencies, and guards concurrent esbuild initialization.
- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/demo/src/main.tsx — Demo now provides host UI components and a sample widget importing from `@live/base`.

## 2026-04-30

Polished the end-to-end demo harness with four seeded widget examples, a sample picker/create flow, CodeMirror TSX editor with syntax highlighting, and a dark glassmorphism UI refresh.

### Related Files

- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/demo/src/main.tsx — Adds sample widget catalog and CodeMirror editor.
- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/demo/src/style.css — Adds polished dark UI and widget-specific visual styles.
- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/server/main.go — Seeds multiple demo widget payloads at server startup.

## 2026-04-30

- Initial workspace created


## 2026-04-30

Created ticket workspace and drafted architecture/reference/docs + diary for browser-side React widget hot-reload implementation planning.

### Related Files

- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/design-doc/01-browser-side-react-widget-hot-reload-architecture.md — Design baseline and architecture planning artifacts for ticket execution.


## 2026-04-30

Added RelatedFiles notes for index metadata to satisfy docmgr validation requirements.

### Related Files

- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/index.md — RelatedFiles notes added for design/reference/diary docs.


## 2026-04-30

Uploaded ticket documentation bundle to reMarkable at /ai/2026/04/30/BROWSER-RELOAD-1 (pdf: BROWSER-RELOAD-1 Browser-side React hot reload widget injection).

### Related Files

- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/design-doc/01-browser-side-react-widget-hot-reload-architecture.md — Primary implementation design used for generated PDF bundle.


## 2026-04-30

Completed Task 1: acceptance criteria and threat model playbook added; documented implementation baseline checks in task list.

### Related Files

- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/playbooks/01-acceptance-criteria-and-threat-model.md — Defines MVP security and completion gates before runtime implementation.


## 2026-04-30

Implemented runtime prototype package (compile pipeline, schema, host API, import policy, renderer, error boundary, security checks, iframe placeholder), plus test/QA playbook and implementation notes. Updated tasks as completed for items 2-9.

### Related Files

- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/tasks.md — Tracks implemented tasks and remaining handoff action.


## 2026-04-30

Uploaded updated implementation+QA documentation pack to reMarkable as v2 artifact (includes runtime notes, new playbooks, and completed task tracker).

### Related Files

- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/reference/03-live-widget-runtime-notes.md — Contains implementation status after runtime package scaffold and upload.


## 2026-04-30

Added an end-to-end runnable React demo harness: `pnpm build` now type-checks runtime code, bundles a browser app into `server/web/app`, copies `esbuild.wasm`, and the Go server serves the full widget preview UI at `/`.

### Related Files

- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/demo/src/main.tsx — Browser app that fetches `/api/messages`, subscribes to `/api/stream`, renders `WidgetMessage`, and exposes source patch buttons.
- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/package.json — Build/start scripts for runtime, demo bundle, wasm copy, and Go server startup.
- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/server/web/index.html — Shell page that loads the built demo app.

## 2026-04-30

Built a Go harness server under `sources/live-widget-runtime/server` with API endpoints for widget messages, SSE updates, seeded test payloads, and a small static demo page.

### Related Files

- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/server/main.go — Go HTTP server entrypoint and handlers (`/api/messages`, `/api/stream`, static fallback).
- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/server/storage.go — In-memory message store + event bus used by endpoints.
- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/server/web/index.html — Manual local test page + endpoint usage notes.

## 2026-04-30

Updated ticket index status text to reflect implemented runtime scaffold and explicit follow-up integration work remaining.

### Related Files

- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/index.md — Current implementation state is now reflected in ticket overview and remaining follow-up tasks.


## 2026-04-30

Added detailed design guide for importable base widget modules and future widget-to-widget imports using a controlled virtual module registry and dependency graph.

### Related Files

- ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/design-doc/02-importable-base-widget-registry-and-widget-dependency-design.md — Primary analysis/design guide for safe widget imports and dependency reload behavior.

