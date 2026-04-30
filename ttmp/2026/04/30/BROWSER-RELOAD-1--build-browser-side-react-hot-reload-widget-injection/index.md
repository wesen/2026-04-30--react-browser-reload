---
Title: Build browser-side React hot reload widget injection
Ticket: BROWSER-RELOAD-1
Status: active
Topics:
    - chat
    - frontend
    - react
    - hot-reload
    - security
DocType: index
Intent: long-term
Owners:
    - manuel
RelatedFiles:
    - Path: ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/design-doc/01-browser-side-react-widget-hot-reload-architecture.md
      Note: Architecture rationale and runtime design decisions.
    - Path: ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/design-doc/02-importable-base-widget-registry-and-widget-dependency-design.md
      Note: Detailed follow-up design for approved base widget imports
    - Path: ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/playbooks/01-acceptance-criteria-and-threat-model.md
      Note: Defines task gates
    - Path: ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/playbooks/02-test-and-qa-plan.md
      Note: QA/test harness plan for compile/render/reload/security scenarios.
    - Path: ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/reference/01-browser-side-live-widget-injection-guide-for-interns.md
      Note: Practical reference/checklist for implementing intern onboarding path.
    - Path: ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/reference/02-diary.md
      Note: Worklog/decision log for the design pass.
    - Path: ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/reference/03-live-widget-runtime-notes.md
      Note: Implementation notes and file mapping for the first code draft.
    - Path: ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/demo/src/main.tsx
      Note: End-to-end React demo app that renders live widgets from the Go API.
    - Path: ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/server/main.go
      Note: Go harness server entrypoint and API routes for manual verification.
    - Path: ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/server/web/index.html
      Note: Browser page served by the harness for quick API checks.
ExternalSources: []
Summary: Design docs + implementation guide for browser-side React widget hot reload runtime.
LastUpdated: 2026-04-30T16:02:24.821823394-04:00
WhatFor: ""
WhenToUse: ""
---











# Build browser-side React hot reload widget injection

## Overview

Build a browser-side TSX runtime for chat widget injection with compile→blob→dynamic import flow, plus hot-reload replacement behavior and security-aware execution model.

- ✅ **Scope:** implemented a complete runtime scaffold (types, compiler bridge, renderer, policy, security checks, and QA notes), plus a Go harness server and bundled React demo for local end-to-end widget verification.
- ⚠️ **State:** the harness now runs end-to-end locally; production iframe transport and integration into the eventual host app remain follow-up work.

## Key Links

- **Related Files**: See frontmatter RelatedFiles field
- **External Sources**: See frontmatter ExternalSources field

## Status

Current status: **active**

## Topics

- chat
- frontend
- react
- hot-reload
- security

## Tasks

See [tasks.md](./tasks.md) for the current task list.

## Changelog

See [changelog.md](./changelog.md) for recent changes and decisions.

## Structure

- design/ - Architecture and design documents
- reference/ - Prompt packs, API contracts, context summaries
- playbooks/ - Command sequences and test procedures
- scripts/ - Temporary code and tooling
- various/ - Working notes and research
- archive/ - Deprecated or reference-only artifacts
