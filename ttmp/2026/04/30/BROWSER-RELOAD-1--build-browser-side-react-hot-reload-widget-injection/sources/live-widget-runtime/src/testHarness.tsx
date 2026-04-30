import type React from "react";
import { compileLiveWidget, cleanupWidgetRuntime } from "./liveWidgetRuntime";
import { buildMessage } from "./chatMessage";
import type { ChatMessage } from "./types";

export const VALID_WIDGET_SOURCE = `
export default function CounterWidget() {
  const [count, setCount] = React.useState(0);
  return (
    <div>
      <p>count:{count}</p>
      <button onClick={() => setCount(count + 1)}>inc</button>
    </div>
  );
}
`;

export const INVALID_WIDGET_SOURCE = `
export default function Broken() {
  return <div>{missing.value}</div>;
}
`;

export const BAD_IMPORT_SOURCE = `
import React from 'react';
export default function Noop() { return <div>Noop</div>; }
`;

export async function runHarnessCompile(host: { React: typeof React }) {
  const message: ChatMessage = buildMessage("widget", "harness-msg", VALID_WIDGET_SOURCE);

  const compiled = await compileLiveWidget(message, { host, sourceMap: true, filename: "harness.tsx" });

  await cleanupWidgetRuntime(message.id);
  return {
    compiledType: typeof compiled.component,
    compiledUrl: compiled.moduleUrl,
    compiledAt: compiled.compiledAt,
    sourceHash: compiled.sourceHash,
  };
}
