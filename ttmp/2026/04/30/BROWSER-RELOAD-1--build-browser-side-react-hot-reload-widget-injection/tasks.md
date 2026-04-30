# Tasks

## TODO

- [ ] Integrate runtime into real app message rendering pipeline
- [ ] Add CI automated tests in consuming app
- [ ] Add dirty marking and optional importer recompilation when widget dependencies change
- [ ] Replace untrusted iframe placeholder with production-safe sandbox mini-app

## Completed

- [x] Define acceptance criteria, threat model, and trusted vs untrusted widget policy
- [x] Design and document the runtime data flow for user-generated TSX -> compile -> blob import -> component render
- [x] Implement host API contract and host-exposed globals (React + approved UI primitives)
- [x] Implement Browser-side compile pipeline in a dedicated runtime module (esbuild-wasm or babel/standalone)
- [x] Build timeline message schema and rendering path for widget messages
- [x] Add live-reload behavior with source-change invalidation and component swap strategy
- [x] Add import policy (disallow bare imports initially, then allowlisted import map/plugin strategy)
- [x] Add security hardening: ErrorBoundary, CSP checks, and untrusted execution path via sandboxed iframe
- [x] Create test strategy, mock harness for compile failures, and QA scenarios
- [x] Add acceptance and threat model playbook for policy and pass criteria
- [x] Add initial implementation notes and source code package for `BROWSER-RELOAD-1`
- [x] Add `WidgetRuntime` test harness sketch and security/iframe scaffolding
- [x] Build a Go-based harness server (`/api/messages`, `/api/stream`) for local runtime integration and manual verification
- [x] Add end-to-end React demo harness served by the Go server, including wasm copy/build scripts and manual hot-reload controls
- [x] Add polished demo UI, multiple seeded sample widgets, and CodeMirror syntax-highlighted source editor
- [x] Design importable base widget registry and future widget-to-widget import system
- [x] Implement MVP `@live/base` virtual module registry and demo imported base widget
- [x] Add `@live/charts` virtual module and split chart components out of `@live/base`
- [x] Replace MVP regex import rewriting with parser-backed `es-module-lexer` import analysis and unit tests
- [x] Implement MVP widget-to-widget imports with compiled widget registry entries, self-import rejection, dependency graph, and cycle detection
- [x] Finalize and upload implementation documentation bundle to reMarkable

## Notes

- This implementation currently exists as a scaffold package under `sources/live-widget-runtime`.
- Production integration should proceed in the consuming app repo, where compile/runtime dependencies and tests can be wired end-to-end.