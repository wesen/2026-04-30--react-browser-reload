# Tasks

## TODO

- [ ] Finalize docs: design doc, implementation guide, API references, and upload to reMarkable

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
- [x] Add `WidgetRuntime` test harness sketch and security/iframe scaffolding.

## Notes

- The code package is intentionally scaffolded for a dedicated follow-up integration pass in a real app repo.
- The remaining step is packaging handoff (changelog/doc refresh + final reMarkable upload).