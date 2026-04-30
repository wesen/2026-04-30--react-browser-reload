---
Title: Importable base widgets and widget dependency registry design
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
  - ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/importPolicy.ts
  - ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/liveWidgetRuntime.ts
  - ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/host.ts
  - ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/sources/live-widget-runtime/src/WidgetMessage.tsx
  - ttmp/2026/04/30/BROWSER-RELOAD-1--build-browser-side-react-hot-reload-widget-injection/design-doc/01-browser-side-react-widget-hot-reload-architecture.md
ExternalSources: []
Summary: >
  Detailed design for allowing hot-reloaded browser TSX widgets to import approved base widget modules
  and, eventually, previously injected widgets through a controlled virtual-module registry.
LastUpdated: 2026-04-30T16:48:00.000000000-04:00
WhatFor: "Designing safe imports for browser-side hot-reloaded React widget source."
WhenToUse: "Use before implementing imports from base widget libraries or previously compiled widget modules."
---

# Importable base widgets and widget dependency registry design

## 1. Purpose of this document

The current live widget runtime deliberately rejects bare imports in strict mode. That is a good first safety boundary, but it also means widget source has to be self-contained. The next useful step is to let authors import from a controlled set of host-provided modules, such as `@live/base`, `@live/charts`, or `@live/layout`, and eventually import selected previously injected widgets.

This document explains how to do that without accidentally turning the runtime into an uncontrolled package manager. It is written for a new intern who needs to understand not only which files to edit, but why this problem is more subtle than replacing one string with another.

By the end, the reader should understand:

- why browser blob modules can import other modules only if their specifiers resolve to real URLs,
- why Vite HMR and import maps are not the right primitive for per-widget runtime imports,
- how to expose base widget libraries as virtual module specifiers,
- how to rewrite approved imports to blob/module URLs before dynamic import,
- how to let one generated widget import another without breaking cache cleanup,
- what safety rules prevent dependency cycles, stale references, and untrusted capability leaks,
- which files in this project would change when the design is implemented.

## 2. The current baseline

The current runtime compiles a single widget message into a standalone module. The important files are:

| File | Current role |
|---|---|
| `src/liveWidgetRuntime.ts` | Initializes `esbuild-wasm`, wraps source with host React bindings, transforms TSX, creates a blob URL, dynamically imports it, and caches the component by message id. |
| `src/importPolicy.ts` | Rejects bare imports in strict mode, or rewrites a small allowlist in allowlist mode. |
| `src/host.ts` | Installs `window.__LIVE_WIDGET_HOST__` so generated widgets use the host app's React instance. |
| `src/WidgetMessage.tsx` | React wrapper that compiles a message source, stores the compiled component, and renders loading/error/fallback states. |
| `server/main.go` | Serves demo widget messages, `/esbuild.wasm`, built Vite assets, and SSE updates. |
| `demo/src/main.tsx` | Demo app that fetches messages, renders `WidgetMessage`, and allows source editing through CodeMirror. |

The current compile path looks like this:

```mermaid
flowchart TD
    A[Widget message source] --> B[validateAndRewriteImports]
    B --> C[Inject host React prelude]
    C --> D[esbuild.transform loader=tsx format=esm]
    D --> E[Blob URL]
    E --> F[dynamic import(blobUrl)]
    F --> G[default export React component]
    G --> H[WidgetMessage render]
```

This works because the widget has no unresolved imports. After transform, the generated ESM module is self-contained except for the injected global `window.__LIVE_WIDGET_HOST__`.

## 3. The problem: imports need a resolver

A browser ESM module can import only things the browser can resolve. If a blob module contains this code:

```js
import { Card } from "@live/base";
```

then the browser asks: what URL is `@live/base`? In a Vite source file, the bundler answers that question before the browser sees the module. In a generated blob module, there is no bundler graph at runtime. The browser receives a module string and tries to resolve the specifier by native ESM rules.

Native browser resolution accepts things like:

```js
import { x } from "./relative.js";
import { y } from "/absolute/path.js";
import { z } from "https://example.com/module.js";
import { w } from "blob:https://site/...";
```

It does not know what to do with arbitrary bare specifiers like:

```js
import { Card } from "@live/base";
import Chart from "@company/charts";
```

Therefore the runtime must introduce a resolver. In this project, the resolver should not be a general-purpose npm resolver. It should be a controlled virtual-module registry.

## 4. Design principle: imports are capabilities

The most important rule is this:

> An import in widget source is a request for a capability.

If a widget imports `@live/base`, it is asking for whatever API that module exports. If it imports `@live/widgets/sales-dashboard`, it is asking to compose another runtime widget. If it imports `react`, it may create a duplicate React instance or bypass the host-controlled React binding.

That means import resolution belongs in the security model, not merely in the compiler. The import resolver should answer four questions for every import:

1. **Is this specifier allowed?** For example, `@live/base` may be allowed while `react` is rejected.
2. **Which concrete module URL should it resolve to?** The browser needs a URL, not an abstract name.
3. **Which trust boundary does this module cross?** Trusted widgets should not import untrusted modules inline.
4. **How long must the imported module remain alive?** If a compiled widget imports another blob module, cleanup must not revoke that dependency while it is still used.

The rest of this document follows from those four questions.

## 5. Proposed architecture

Introduce a new runtime subsystem called the **module registry**. It owns approved virtual specifiers and resolves them to browser-importable URLs.

```mermaid
flowchart TD
    A[Widget source with imports] --> B[Import scanner]
    B --> C[ModuleRegistry.resolve(specifier)]
    C --> D{Allowed?}
    D -->|No| E[Compile error: import not allowed]
    D -->|Yes| F[Rewrite import specifier to URL]
    F --> G[esbuild.transform]
    G --> H[Blob URL for widget module]
    H --> I[dynamic import]

    subgraph Registry
      J[@live/base -> facade blob URL]
      K[@live/charts -> facade blob URL]
      L[@live/widgets/id -> compiled widget blob URL]
    end

    C --> Registry
```

The new conceptual parts are:

| Part | Responsibility |
|---|---|
| `ModuleRegistry` | Stores virtual specifier to module URL mappings and metadata. |
| `BaseWidgetRegistry` | Defines host-provided base components and helpers. |
| `WidgetModuleRegistry` | Publishes selected compiled widgets so later widgets can import them. |
| `ImportResolver` | Parses source imports, checks policy, asks the registry for URLs, and rewrites specifiers. |
| `DependencyGraph` | Tracks which widget imports which module so blob URLs are not revoked too early. |

A minimal implementation can combine these into one file at first, but the responsibilities should remain separate in the design.

## 6. What imports should look like for widget authors

The author-facing API should be simple. A widget should be able to write:

```tsx
import { Card, Button, Stack } from "@live/base";
import { MetricGrid, Sparkline } from "@live/charts";

export default function RevenueWidget(props) {
  return (
    <Card title="Revenue">
      <Stack gap={8}>
        <MetricGrid items={props.metrics} />
        <Sparkline values={props.values} />
        <Button onClick={() => props.onRefresh?.()}>Refresh</Button>
      </Stack>
    </Card>
  );
}
```

Later, after widget-to-widget imports are implemented, a widget might write:

```tsx
import RevenueWidget from "@live/widgets/revenue-card";
import { Card } from "@live/base";

export default function Dashboard() {
  return (
    <Card title="Dashboard">
      <RevenueWidget region="EU" />
      <RevenueWidget region="US" />
    </Card>
  );
}
```

The important point is that these are not npm imports. They are application-defined virtual imports. The host decides what `@live/base` and `@live/widgets/revenue-card` mean.

## 7. How base widgets should be provided

Base widgets are host-owned React components. Examples:

- `Card`
- `Button`
- `Stack`
- `MetricGrid`
- `Sparkline`
- `Alert`
- `DataTable`
- `Tabs`
- `Badge`

There are two practical ways to expose them to generated modules.

### Option A: facade modules over host globals

The runtime can create a small generated module that re-exports components from `window.__LIVE_WIDGET_HOST__`:

```js
const source = `
  const host = window.__LIVE_WIDGET_HOST__;
  export const Card = host.UI.Card;
  export const Button = host.UI.Button;
  export const Stack = host.UI.Stack;
  export default host.UI;
`;

const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
registry.register("@live/base", { url, kind: "base", trustLevel: "trusted" });
```

Then widget source:

```tsx
import { Card } from "@live/base";
```

is rewritten to:

```tsx
import { Card } from "blob:https://app/...";
```

This is the recommended first implementation because it preserves one React instance. The base module does not bundle React. It simply reads host-owned values.

### Option B: static built modules served by the app

The app can also serve stable files:

```text
/live-modules/base.js
/live-modules/charts.js
```

Then `@live/base` rewrites to `/live-modules/base.js`.

This is simpler for browser caching and DevTools, but it requires a build step for the base module package. For a runtime harness, facade blob modules are faster to implement.

### Recommendation

Start with facade blob modules over host globals. Move to static served modules only after the base component API stabilizes.

## 8. The registry data model

A registry entry should include more than a URL. It should include metadata needed for safety and cleanup.

```ts
type RuntimeModuleKind = "base" | "helper" | "compiled-widget" | "external-url";

type RuntimeModuleEntry = {
  specifier: string;
  url: string;
  kind: RuntimeModuleKind;
  trustLevel: "trusted" | "untrusted";
  ownerMessageId?: string;
  version?: string;
  sourceHash?: string;
  exports?: string[];
  createdAt: string;
  refCount: number;
  revokeOnCleanup: boolean;
};
```

Each field exists for a reason:

- `specifier` is the author-facing name such as `@live/base`.
- `url` is what the browser can actually import.
- `kind` lets policy distinguish base modules from compiled widgets.
- `trustLevel` prevents unsafe cross-boundary imports.
- `ownerMessageId` links compiled widget modules to their message.
- `version` and `sourceHash` make dependency behavior explicit during reload.
- `exports` can power editor autocomplete and better error messages.
- `refCount` and `revokeOnCleanup` prevent premature `URL.revokeObjectURL` calls.

The minimal MVP can omit `exports` and `refCount`, but it should not omit `kind`, `trustLevel`, or `ownerMessageId` for compiled widget modules.

## 9. Import rewriting

The existing `importPolicy.ts` uses a simple regular expression. That was acceptable when strict mode rejected imports entirely, but it is not enough for a real registry because JavaScript import syntax has several forms:

```ts
import DefaultThing from "@live/base";
import { Card, Button as LiveButton } from "@live/base";
import * as Base from "@live/base";
import "@live/polyfill";
const mod = await import("@live/base");
```

A robust implementation should use an import parser such as `es-module-lexer` or an AST parser. If we want to keep dependencies small at first, we can support only static imports and reject dynamic imports with a clear error.

### MVP supported syntax

Support:

```ts
import X from "specifier";
import { X } from "specifier";
import * as X from "specifier";
import "specifier";
```

Reject for now:

```ts
await import("specifier");
require("specifier");
export * from "specifier";
export { X } from "specifier";
```

Those can be added later. The first goal is safe, understandable behavior.

### Pseudocode

```ts
async function rewriteImports(source, context) {
  const imports = parseStaticImports(source);
  const replacements = [];

  for (const imp of imports) {
    const specifier = imp.specifier;
    const resolution = await moduleRegistry.resolve(specifier, context);

    if (!resolution.allowed) {
      throw new Error(`Import not allowed: ${specifier}. ${resolution.reason}`);
    }

    replacements.push({
      start: imp.specifierStart,
      end: imp.specifierEnd,
      text: resolution.url,
    });
  }

  return applyReplacementsFromEnd(source, replacements);
}
```

Replacements should be applied from the end of the source to the beginning so earlier offsets remain valid.

## 10. Changes to `importPolicy.ts`

The current file has:

```ts
export function validateAndRewriteImports(source: string, mode: ImportPolicyMode): string
```

The new version should become asynchronous because widget-to-widget imports may require compiling or resolving another module first:

```ts
export async function validateAndRewriteImports(
  source: string,
  context: ImportResolutionContext,
): Promise<ImportRewriteResult>
```

Proposed types:

```ts
type ImportResolutionContext = {
  messageId: string;
  trustLevel: "trusted" | "untrusted";
  allowlistMode: "strict" | "allowlist";
  registry: RuntimeModuleRegistry;
  allowWidgetImports: boolean;
};

type ImportRewriteResult = {
  source: string;
  dependencies: RuntimeModuleEntry[];
};
```

`dependencies` is critical. `liveWidgetRuntime.ts` needs to know which module URLs the compiled widget depends on so cleanup can be safe.

## 11. Changes to `liveWidgetRuntime.ts`

The current compile function does this:

```ts
const rewrittenSource = validateAndRewriteImports(message.source, hostPolicy.allowlistMode);
```

It should become:

```ts
const importResult = await validateAndRewriteImports(message.source, {
  messageId: message.id,
  trustLevel: hostPolicy.trustLevel,
  allowlistMode: hostPolicy.allowlistMode,
  registry: options.registry ?? defaultRegistry,
  allowWidgetImports: options.allowWidgetImports ?? false,
});

const rewrittenSource = importResult.source;
```

The compiled cache entry should record dependencies:

```ts
type CompiledEntry = {
  moduleUrl: string;
  sourceHash: string;
  component: React.ComponentType<Record<string, unknown>>;
  compiledAt: string;
  dependencies: RuntimeModuleEntry[];
};
```

When a widget is replaced, the runtime should release dependency references for the old version and acquire references for the new version.

```ts
function swapCompiledEntry(messageId, nextEntry) {
  const previous = compiledById.get(messageId);
  if (previous) {
    registry.release(previous.dependencies);
    URL.revokeObjectURL(previous.moduleUrl);
  }

  registry.retain(nextEntry.dependencies);
  compiledById.set(messageId, nextEntry);
}
```

The exact ref-counting can be deferred for base modules if they are process-lifetime modules. It cannot be deferred forever for widget-to-widget imports.

## 12. Base widget module implementation sketch

Add a new file:

```text
src/moduleRegistry.ts
```

Sketch:

```ts
export class RuntimeModuleRegistry {
  private entries = new Map<string, RuntimeModuleEntry>();

  register(entry: RuntimeModuleEntry) {
    this.entries.set(entry.specifier, entry);
  }

  resolve(specifier: string, context: ImportResolutionContext): ModuleResolution {
    const entry = this.entries.get(specifier);
    if (!entry) {
      return { allowed: false, reason: `Unknown module ${specifier}` };
    }

    if (context.trustLevel === "trusted" && entry.trustLevel !== "trusted") {
      return { allowed: false, reason: "Trusted inline widget cannot import untrusted module" };
    }

    return { allowed: true, entry, url: entry.url };
  }
}

export function installBaseWidgetModules(registry, host) {
  const source = `
    const UI = window.__LIVE_WIDGET_HOST__.UI || {};
    export const Card = UI.Card;
    export const Button = UI.Button;
    export const Stack = UI.Stack;
    export const Badge = UI.Badge;
    export default UI;
  `;

  const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));

  registry.register({
    specifier: "@live/base",
    url,
    kind: "base",
    trustLevel: "trusted",
    createdAt: new Date().toISOString(),
    refCount: Infinity,
    revokeOnCleanup: false,
  });
}
```

This lets widget authors import from `@live/base`, while the actual values still come from `window.__LIVE_WIDGET_HOST__.UI`.

## 13. Host UI component contract

`host.ts` already installs:

```ts
window.__LIVE_WIDGET_HOST__ = {
  React: context.React,
  UI: context.UI,
  allowedHelpers: context.allowedHelpers,
};
```

For base widget imports, define an explicit UI shape. Do not leave it as arbitrary `Record<string, unknown>` forever.

```ts
type LiveWidgetUI = {
  Card: React.ComponentType<CardProps>;
  Button: React.ComponentType<ButtonProps>;
  Stack: React.ComponentType<StackProps>;
  Badge: React.ComponentType<BadgeProps>;
  MetricGrid?: React.ComponentType<MetricGridProps>;
  Sparkline?: React.ComponentType<SparklineProps>;
};
```

The base module should export only what the host intentionally exposes. If a component is not in `LiveWidgetUI`, widget source should not be able to import it.

## 14. Importing previously injected widgets

Importing previously injected widgets is possible, but it is a second phase. It has more failure modes than base widget imports because the dependency can change, disappear, fail compilation, or import the importing widget back.

### Author-facing idea

A widget could import another widget by stable id or alias:

```tsx
import RevenueCard from "@live/widgets/revenue-card";

export default function Dashboard() {
  return <RevenueCard region="EU" />;
}
```

There are two possible semantics.

### Semantics A: import latest version

`@live/widgets/revenue-card` always resolves to the latest compiled blob URL for that widget.

Benefits:

- Simple author experience.
- Dashboard automatically picks up changes to `revenue-card`.

Costs:

- Dependency invalidation becomes necessary.
- When `revenue-card` reloads, every importer may need to recompile or remount.
- A failed reload must preserve previous dependency URLs.

### Semantics B: import pinned version

`@live/widgets/revenue-card@h1234` resolves to a specific source hash.

Benefits:

- More deterministic.
- No surprise changes when dependencies reload.
- Easier caching and cleanup.

Costs:

- Author experience is more awkward.
- Updating dependencies requires changing import specifiers or a lockfile-like mapping.

### Recommendation

Start with latest-version imports for demo/development, but internally resolve them to pinned entries during compilation. That means the source can say:

```ts
import RevenueCard from "@live/widgets/revenue-card";
```

but the compiled module actually imports:

```ts
import RevenueCard from "blob:https://app/compiled-revenue-card-h1234";
```

The compiler records that `Dashboard` depends on `revenue-card` at hash `h1234`. Later, if `revenue-card` changes, the runtime can decide whether to recompile dashboard automatically or show a dependency update indicator.

## 15. Dependency graph

Widget-to-widget imports require a graph. Without a graph, cleanup and reload behavior will be wrong.

```mermaid
flowchart TD
    A[dashboard widget] --> B[revenue-card widget]
    A --> C[sparkline widget]
    B --> D[@live/base]
    C --> D
```

The graph should answer:

- Which modules does this widget import?
- Which widgets import this widget?
- Would adding this import create a cycle?
- Can this blob URL be revoked yet?
- Which widgets need refresh after a dependency updates?

Minimal graph types:

```ts
type WidgetDependencyGraph = {
  importsByWidget: Map<string, Set<string>>;
  importersByWidget: Map<string, Set<string>>;
};
```

Cycle check pseudocode:

```ts
function wouldCreateCycle(fromWidgetId, toWidgetId) {
  // If the target can already reach the source, adding source -> target creates a cycle.
  return canReach(toWidgetId, fromWidgetId);
}

function canReach(start, target) {
  const seen = new Set();
  const stack = [start];

  while (stack.length) {
    const current = stack.pop();
    if (current === target) return true;
    if (seen.has(current)) continue;
    seen.add(current);
    for (const next of importsByWidget.get(current) ?? []) {
      stack.push(next);
    }
  }

  return false;
}
```

Cycle rejection should produce a clear error:

```text
Import cycle rejected: widget dashboard imports revenue-card, but revenue-card already imports dashboard.
```

## 16. Reload propagation for widget dependencies

When a base module changes, all widgets importing it may need recompilation. In practice, base modules change only during host app deploys, so this can be ignored for the first implementation.

When a widget module changes, importers may need attention immediately. There are three strategies.

| Strategy | Behavior | Pros | Cons |
|---|---|---|---|
| No propagation | Existing importers keep using the old blob URL until manually recompiled. | Simple and deterministic. | Updates feel stale. |
| Eager propagation | Recompile all transitive importers after dependency changes. | Live dashboard behavior. | Can trigger compile storms and cascading failures. |
| Dirty marking | Mark importers as stale and recompile when viewed or when user clicks update. | Safer and easier to debug. | More UI state to explain. |

Recommendation: implement **dirty marking** first.

```ts
function onWidgetRecompiled(widgetId) {
  for (const importer of graph.importersOf(widgetId)) {
    markWidgetDirty(importer, `Dependency ${widgetId} changed`);
  }
}
```

The UI can show:

```text
This widget uses updated dependencies. Recompile now?
```

For the demo harness, a simpler eager recompile is acceptable, but production should prefer dirty marking.

## 17. How this interacts with hot reload

Base imports do not fundamentally change the hot reload loop. They add a resolution step before transformation.

Current loop:

```text
source changes -> compile source -> import blob -> render component
```

New loop:

```text
source changes
  -> parse imports
  -> resolve imports to module URLs
  -> rewrite source
  -> compile source
  -> import blob
  -> record dependencies
  -> render component
```

The important additional invariant is:

> A compiled widget entry is not only a component. It is a component plus the exact dependency URLs used to create it.

That invariant lets the runtime answer questions later: why did this widget render this way, which dependencies does it need, and which blob URLs must remain alive?

## 18. Security rules

The following rules should be treated as acceptance criteria.

1. **Do not allow arbitrary npm-style imports.** Only registered virtual specifiers should resolve.
2. **Do not allow widgets to import `react` directly in strict mode.** React must come from host injection.
3. **Do not allow trusted inline widgets to import untrusted widget modules.** That crosses the sandbox boundary in the wrong direction.
4. **Do not allow untrusted iframe widgets to import host-only modules unless those modules are explicitly available inside the iframe runtime.** A sandbox must not reach through to parent globals.
5. **Reject cycles for widget-to-widget imports.** Cycles are hard to reason about and unnecessary for the first implementation.
6. **Record dependencies at compile time.** Do not rely on later string inspection.
7. **Keep previous-good dependency URLs alive after failed reload.** A failed dependency update must not break already-rendered widgets.
8. **Expose small base modules.** Prefer `@live/base` and `@live/charts` over a huge `@live/everything` capability.

## 19. Suggested file changes

### New files

```text
src/moduleRegistry.ts
src/baseWidgets.ts
src/dependencyGraph.ts
src/importParser.ts
src/__tests__/moduleRegistry.test.ts
src/__tests__/importRewrite.test.ts
```

### Existing files to update

| File | Change |
|---|---|
| `src/types.ts` | Add registry, dependency, and import resolution types. |
| `src/host.ts` | Narrow `UI` type and install base module registry during runtime init. |
| `src/importPolicy.ts` | Replace regex-only handling with parser-backed async import rewriting. |
| `src/liveWidgetRuntime.ts` | Await import rewrite, record dependencies, retain/release registry entries. |
| `src/WidgetMessage.tsx` | Surface dependency/compile errors clearly in the UI. |
| `demo/src/main.tsx` | Add sample widgets that import from `@live/base`. |
| `playbooks/02-test-and-qa-plan.md` | Add test cases for base imports, denied imports, dependency reload, and cycle rejection. |

## 20. MVP implementation plan

### Phase 1: base widgets only

Implement `@live/base` as a facade module over `window.__LIVE_WIDGET_HOST__.UI`.

Acceptance checks:

- `import { Card } from "@live/base"` compiles and renders.
- `import React from "react"` still fails in strict mode.
- Missing exports produce understandable runtime errors.
- `/esbuild.wasm` and Vite app assets still serve correctly.

### Phase 2: parser-backed static import rewriting

Replace the regular expression with a real parser for static imports.

Acceptance checks:

- default, named, namespace, and side-effect imports are handled.
- unknown specifiers are rejected.
- dynamic imports are rejected with a specific message.

### Phase 3: dependency metadata

Add `dependencies` to compiled entries.

Acceptance checks:

- compiled widgets record `@live/base` as a dependency.
- cleanup does not revoke process-lifetime base module URLs.
- failed reload does not release previous-good dependencies.

### Phase 4: import previously injected widgets

Publish compiled widget modules under `@live/widgets/<alias-or-id>`.

Acceptance checks:

- widget B can import widget A after A has compiled successfully.
- importing an unknown widget fails clearly.
- import cycles are rejected.
- deleting widget A marks widget B stale or prevents deletion while B depends on it.

### Phase 5: reload propagation

Add dirty marking for importers.

Acceptance checks:

- changing widget A marks widget B stale if B imports A.
- widget B can be manually recompiled against the new dependency.
- old dependency blob URLs are retained until no compiled importer references them.

## 21. Example end state

A future demo widget should be able to look like this:

```tsx
import { Card, Button, Stack } from "@live/base";
import { Sparkline } from "@live/charts";

export default function SalesWidget(props) {
  const [selected, setSelected] = React.useState("EU");

  return (
    <Card title="Sales">
      <Stack gap={12}>
        <Sparkline values={props.series[selected]} />
        <Button onClick={() => setSelected("US")}>US</Button>
        <Button onClick={() => setSelected("EU")}>EU</Button>
      </Stack>
    </Card>
  );
}
```

The author sees simple imports. The runtime sees a controlled dependency graph:

```text
SalesWidget
  imports @live/base -> blob://base-facade
  imports @live/charts -> blob://charts-facade
  uses host React -> window.__LIVE_WIDGET_HOST__.React
```

That is the ideal split. The author writes familiar TSX. The runtime keeps imports explicit, inspectable, and revocable.

## 22. Common misunderstandings

### "Can we just use an import map?"

Import maps are document-level configuration. They are not designed to be mutated per widget source edit, and browser support expects them to be installed before module loading. They may be useful for stable base modules, but they do not solve per-widget dynamic dependency registration cleanly.

### "Can esbuild bundle the imports for us?"

The current runtime uses `esbuild.transform`, not `esbuild.build` with plugins. Transform is fast and simple, but it does not resolve and bundle imports. A full build pipeline inside the browser is possible, but it adds plugin complexity and still needs a security policy. A registry plus import rewriting is easier to reason about.

### "Why not allow importing React?"

React hooks depend on React identity. If a widget imports a different React module from the host app, hooks can fail with invalid hook call errors. The host should inject React and base modules should re-export host-owned components.

### "Can imported widgets preserve state across reload?"

Not automatically. A new compiled module means a new component identity. If state preservation is required, it should be explicit through props or a widget-scoped store, not accidental through module cache behavior.

## 23. Final recommendation

Implement this in two tracks:

1. **Base widget imports first.** Add `@live/base` and maybe `@live/charts` as host-global facade modules. This unlocks useful authoring without introducing dependency graph complexity.
2. **Widget-to-widget imports second.** Only after base imports are stable, add `@live/widgets/<id>` with dependency tracking, cycle detection, dirty marking, and safe blob URL retention.

This sequencing keeps the runtime teachable. A new intern can implement and test the base import path in isolation. Once that path is correct, widget-to-widget imports become an extension of the same registry idea rather than a separate magic system.
