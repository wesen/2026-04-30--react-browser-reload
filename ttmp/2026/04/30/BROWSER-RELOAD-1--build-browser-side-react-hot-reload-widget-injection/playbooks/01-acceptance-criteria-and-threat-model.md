---
Title: Acceptance criteria and threat model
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
RelatedFiles: []
ExternalSources: []
Summary: >
  Security-minded acceptance gates and threat model for browser-side runtime widget execution.
LastUpdated: 2026-04-30T16:16:00.000000000-04:00
WhatFor: "Implementation readiness checks"
WhenToUse: "Use this before and during runtime implementation and during security review"
---

# Acceptance Criteria and Threat Model

## Acceptance criteria (must pass before moving to implementation)

### Core function

- [ ] A chat message with `type: "widget"` and `source` renders to the timeline as a React component.
- [ ] Widget source is compiled in-browser in the widget runtime context.
- [ ] Widget module is imported through an ephemeral Blob URL (no static build-time asset URL).
- [ ] Runtime emits a readable compile/render error state, not a hard app crash.
- [ ] Re-render path supports source change without page reload.
- [ ] Old Blob URLs are revoked when recompiling.

### Import and execution policy

- [ ] Initial mode only allows host API globals and rejects bare imports.
- [ ] Future allowlist mode can map approved module imports deterministically.
- [ ] Host and runtime never load arbitrary remote scripts by default.
- [ ] Unknown/invalid source shapes result in deterministic error boundary fallback.

### Security criteria

- [ ] Default path for untrusted code is sandbox-first (or flagged with explicit risk control).
- [ ] A documented CSP posture exists (exact directives, env-specific).
- [ ] In error conditions, widget execution is isolated and recoverable.

## Threat model (what can go wrong)

### 1) Arbitrary code execution via widget source
- **Threat:** user/model source can perform actions in user context and exfiltrate data.
- **Mitigation:** separate trust levels (trusted internal vs user-generated), sandbox path for untrusted.

### 2) Runtime instability from bad input
- **Threat:** syntax/runtime errors crash timeline or app.
- **Mitigation:** strict compile validation + `WidgetErrorBoundary` + fallback message.

### 3) Dependency abuse
- **Threat:** malicious import attempts or unresolved dependency injection.
- **Mitigation:** reject bare imports by default; allowlist strategy for controlled modules.

### 4) Resource leakage
- **Threat:** unbounded blob URLs + module cache bloat from frequent edits.
- **Mitigation:** per-id module map with strict revoke on every update and on explicit cleanup.

### 5) State inconsistency across reloads
- **Threat:** unexpected local state resets or stale closures.
- **Mitigation:** store widget state externally (in host state layer) when needed.

## Trust levels

- **trusted-hosted:** internal/admin-authored widgets, same-tree execution with host React.
- **untrusted:** user/model generated widgets, sandboxed iframe execution path.

## Rollout gates

- [ ] Security review sign-off on CSP and iframe policy.
- [ ] Manual QA for at least: compile success, compile error, runtime exception, import rejection, reload update.
- [ ] Performance validation under 100 rapid source updates (no memory growth visible in manual testing).