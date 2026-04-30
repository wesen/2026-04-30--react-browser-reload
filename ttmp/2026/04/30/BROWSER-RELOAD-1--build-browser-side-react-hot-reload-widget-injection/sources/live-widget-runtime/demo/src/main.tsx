import React from "react";
import { createRoot } from "react-dom/client";
import CodeMirror from "@uiw/react-codemirror";
import { javascript } from "@codemirror/lang-javascript";
import { WidgetMessage } from "../../src/WidgetMessage";
import type { ChatMessage } from "../../src/types";
import "./style.css";

type MessageListResponse = {
  messages: ChatMessage[];
};

type StreamEvent = {
  type: "created" | "updated" | "deleted";
  messageId: string;
  message: ChatMessage;
  at: string;
};

function Card({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <section className="demo-widget base-card-widget">
      {title ? <h3>{title}</h3> : null}
      {children}
    </section>
  );
}

function Button(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...props} className={`primary-action ${props.className ?? ""}`} />;
}

function Stack({ gap = 8, children }: { gap?: number; children: React.ReactNode }) {
  return <div style={{ display: "flex", flexDirection: "column", gap }}>{children}</div>;
}

function Badge({ children }: { children: React.ReactNode }) {
  return <span className="base-badge">{children}</span>;
}

function MetricGrid({ items }: { items: Array<[string, string, string]> }) {
  return (
    <div className="metric-grid">
      {items.map(([label, value, delta]) => (
        <div className="metric-card" key={label}>
          <span>{label}</span>
          <strong>{value}</strong>
          <em>{delta}</em>
        </div>
      ))}
    </div>
  );
}

function Sparkline({ values }: { values: number[] }) {
  const max = Math.max(...values);
  return (
    <div className="bars">
      {values.map((value, index) => (
        <i key={index} style={{ height: 24 + (value / max) * 86 }} title={String(value)} />
      ))}
    </div>
  );
}

const LIVE_WIDGET_UI = { Card, Button, Stack, Badge, MetricGrid, Sparkline };

const SAMPLE_WIDGETS = {
  composed: {
    label: "Composed widget import",
    props: {},
    source: `import CounterWidget from "@live/widgets/widget-001";
import { Card, Stack, Badge } from "@live/base";

export default function ComposedWidget() {
  return (
    <Card title="Composed from another widget">
      <Stack gap={10}>
        <Badge>@live/widgets/widget-001</Badge>
        <CounterWidget greeting="inside composed widget" />
      </Stack>
    </Card>
  );
}`,
  },
  importedBase: {
    label: "Imported base widgets",
    props: { region: "EU" },
    source: `import { Card, Button, Stack, Badge } from "@live/base";
import { MetricGrid } from "@live/charts";

export default function ImportedBaseWidget(props) {
  const [region, setRegion] = React.useState(props.region || "EU");
  const items = [
    ["Region", region, "live"],
    ["Widgets", "4", "+base"],
    ["Compile", "blob", "esm"],
  ];
  return (
    <Card title="Imported base widgets">
      <Stack gap={10}>
        <Badge>@live/base</Badge>
        <MetricGrid items={items} />
        <Button onClick={() => setRegion(region === "EU" ? "US" : "EU")}>Toggle region</Button>
      </Stack>
    </Card>
  );
}`,
  },
  counter: {
    label: "Counter card",
    props: { greeting: "from the editor" },
    source: `export default function DemoWidget(props) {
  const [count, setCount] = React.useState(0);
  return (
    <section className="demo-widget counter-widget">
      <div>
        <p className="widget-kicker">Interactive TSX</p>
        <h3>Live widget compiled in your browser</h3>
        <p>Greeting prop: {props.greeting || "none"}</p>
      </div>
      <button className="primary-action" onClick={() => setCount(count + 1)}>
        Count: {count}
      </button>
    </section>
  );
}`,
  },
  metrics: {
    label: "Metric dashboard",
    props: { revenue: 128400, conversion: 7.8, latency: 142 },
    source: `export default function MetricsWidget(props) {
  const stats = [
    ["Revenue", "$" + (props.revenue || 128400).toLocaleString(), "+18%"],
    ["Conversion", (props.conversion || 7.8) + "%", "+2.1%"],
    ["Latency", (props.latency || 142) + "ms", "-24ms"],
  ];
  return (
    <section className="demo-widget metrics-widget">
      <p className="widget-kicker">Operations pulse</p>
      <h3>Quarterly launch room</h3>
      <div className="metric-grid">
        {stats.map(([label, value, delta]) => (
          <div className="metric-card" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
            <em>{delta}</em>
          </div>
        ))}
      </div>
    </section>
  );
}`,
  },
  todos: {
    label: "Todo checklist",
    props: {},
    source: `export default function TodoWidget() {
  const [items, setItems] = React.useState([
    { text: "Serve Go API", done: true },
    { text: "Compile TSX in browser", done: true },
    { text: "Ship polished demo", done: false },
  ]);
  return (
    <section className="demo-widget todo-widget">
      <p className="widget-kicker">Launch checklist</p>
      <h3>Runtime readiness</h3>
      {items.map((item, index) => (
        <label className="todo-row" key={item.text}>
          <input
            type="checkbox"
            checked={item.done}
            onChange={() => setItems(items.map((candidate, i) => i === index ? { ...candidate, done: !candidate.done } : candidate))}
          />
          <span>{item.text}</span>
        </label>
      ))}
    </section>
  );
}`,
  },
  sparkline: {
    label: "Sparkline chart",
    props: {},
    source: `export default function SparklineWidget() {
  const values = [12, 18, 14, 24, 31, 27, 36, 48, 44, 58];
  const max = Math.max(...values);
  return (
    <section className="demo-widget spark-widget">
      <p className="widget-kicker">Realtime traffic</p>
      <h3>Requests per minute</h3>
      <div className="bars">
        {values.map((value, index) => (
          <i key={index} style={{ height: 24 + (value / max) * 86 }} title={String(value)} />
        ))}
      </div>
      <strong>{values.at(-1)}k rpm</strong>
    </section>
  );
}`,
  },
} as const;

const DEFAULT_WIDGET_SOURCE = SAMPLE_WIDGETS.importedBase.source;

const BROKEN_WIDGET_SOURCE = `export default function BrokenWidget() {
  return <div>{missing.value}</div>;
}`;

const BAD_IMPORT_SOURCE = `import React from "react";
export default function BadImportWidget() {
  return <div>This should be rejected in strict mode.</div>;
}`;

function App() {
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [selectedId, setSelectedId] = React.useState<string>("widget-001");
  const [draftSource, setDraftSource] = React.useState(DEFAULT_WIDGET_SOURCE);
  const [sampleKey, setSampleKey] = React.useState<keyof typeof SAMPLE_WIDGETS>("importedBase");
  const [status, setStatus] = React.useState("loading");
  const selectedMessage = messages.find((msg) => msg.id === selectedId && msg.type === "widget");

  const refresh = React.useCallback(async () => {
    setStatus("loading messages…");
    const response = await fetch("/api/messages");
    if (!response.ok) {
      throw new Error(`GET /api/messages failed: ${response.status}`);
    }
    const data = (await response.json()) as MessageListResponse;
    setMessages(data.messages);
    const firstWidget = data.messages.find((msg) => msg.type === "widget");
    if (firstWidget) {
      setSelectedId((current) => current || firstWidget.id);
      if (!selectedId || selectedId === firstWidget.id) {
        setDraftSource(firstWidget.source ?? "");
      }
    }
    setStatus(`loaded ${data.messages.length} messages`);
  }, [selectedId]);

  React.useEffect(() => {
    refresh().catch((err) => setStatus(err instanceof Error ? err.message : String(err)));
  }, [refresh]);

  React.useEffect(() => {
    const stream = new EventSource("/api/stream");
    stream.addEventListener("connected", (event) => {
      setStatus(`SSE connected (${(event as MessageEvent).data} messages on server)`);
    });
    stream.addEventListener("message", (event) => {
      const payload = JSON.parse((event as MessageEvent).data) as StreamEvent;
      setMessages((current) => {
        if (payload.type === "deleted") {
          return current.filter((msg) => msg.id !== payload.messageId);
        }
        const index = current.findIndex((msg) => msg.id === payload.messageId);
        if (index === -1) {
          return [...current, payload.message];
        }
        const next = [...current];
        next[index] = payload.message;
        return next;
      });
      if (payload.messageId === selectedId) {
        setDraftSource(payload.message.source ?? "");
      }
      setStatus(`SSE ${payload.type}: ${payload.messageId}`);
    });
    stream.addEventListener("error", () => {
      setStatus("SSE disconnected; refresh still works");
    });
    return () => stream.close();
  }, [selectedId]);

  const patchSelectedSource = async (source: string) => {
    if (!selectedMessage) {
      setStatus("select a widget message first");
      return;
    }
    setStatus(`patching ${selectedMessage.id}…`);
    const response = await fetch(`/api/messages/${encodeURIComponent(selectedMessage.id)}/source`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source }),
    });
    if (!response.ok) {
      const body = await response.text();
      throw new Error(`PATCH failed: ${response.status} ${body}`);
    }
    setDraftSource(source);
    setStatus(`patched ${selectedMessage.id}; widget should hot-reload`);
  };

  const createWidget = async (key: keyof typeof SAMPLE_WIDGETS = sampleKey) => {
    const sample = SAMPLE_WIDGETS[key];
    setStatus(`creating ${sample.label}…`);
    const response = await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "widget",
        source: sample.source,
        props: sample.props,
        widgetRuntime: {
          trustLevel: "trusted",
          allowlistMode: "strict",
          permittedApis: ["React", "useState", "useEffect", "useMemo", "useCallback", "useRef"],
        },
      }),
    });
    if (!response.ok) {
      const body = await response.text();
      throw new Error(`POST failed: ${response.status} ${body}`);
    }
    const msg = (await response.json()) as ChatMessage;
    setSelectedId(msg.id);
    setDraftSource(msg.source ?? "");
    setStatus(`created ${msg.id} from ${sample.label}`);
  };

  const widgetMessages = messages.filter((msg) => msg.type === "widget");

  return (
    <main className="app-shell">
      <header className="hero">
        <div>
          <p className="eyebrow">BROWSER-RELOAD-1 harness</p>
          <h1>Live React widget runtime</h1>
          <p>Go serves message APIs, this page fetches widget source, and your browser compiles TSX via esbuild-wasm.</p>
        </div>
        <div className="status-card">
          <strong>Status</strong>
          <span>{status}</span>
        </div>
      </header>

      <section className="controls glass-card">
        <button onClick={() => refresh().catch((err) => setStatus(String(err)))}>Refresh</button>
        <label className="sample-picker">
          Sample
          <select value={sampleKey} onChange={(event) => setSampleKey(event.target.value as keyof typeof SAMPLE_WIDGETS)}>
            {Object.entries(SAMPLE_WIDGETS).map(([key, sample]) => (
              <option key={key} value={key}>{sample.label}</option>
            ))}
          </select>
        </label>
        <button onClick={() => createWidget().catch((err) => setStatus(String(err)))}>Create selected sample</button>
        <button onClick={() => patchSelectedSource(SAMPLE_WIDGETS[sampleKey].source).catch((err) => setStatus(String(err)))}>Patch selected sample</button>
        <button onClick={() => patchSelectedSource(BROKEN_WIDGET_SOURCE).catch((err) => setStatus(String(err)))}>Patch runtime throw</button>
        <button onClick={() => patchSelectedSource(BAD_IMPORT_SOURCE).catch((err) => setStatus(String(err)))}>Patch bad import</button>
      </section>

      <section className="layout">
        <aside className="panel sidebar">
          <h2>Messages</h2>
          {messages.map((message) => (
            <button
              className={message.id === selectedId ? "message-pill selected" : "message-pill"}
              key={message.id}
              onClick={() => {
                setSelectedId(message.id);
                setDraftSource(message.source ?? "");
              }}
            >
              <span>{message.id}</span>
              <small>{message.type}</small>
            </button>
          ))}
          {widgetMessages.length === 0 ? <p>No widget messages yet.</p> : null}
        </aside>

        <section className="panel preview">
          <h2>Timeline preview</h2>
          <div className="timeline">
            {messages.map((message) => {
              if (message.type === "widget") {
                return (
                  <article className="timeline-card" key={message.id}>
                    <small>{message.id} · widget</small>
                    <WidgetMessage message={message as ChatMessage & { type: "widget" }} host={{ React, UI: LIVE_WIDGET_UI }} />
                  </article>
                );
              }
              return (
                <article className="timeline-card" key={message.id}>
                  <small>{message.id} · text</small>
                  <p>{message.text}</p>
                </article>
              );
            })}
          </div>
        </section>

        <section className="panel editor">
          <h2>Selected widget source</h2>
          <label>
            Widget id
            <select
              value={selectedId}
              onChange={(event) => {
                const id = event.target.value;
                setSelectedId(id);
                const msg = messages.find((candidate) => candidate.id === id);
                setDraftSource(msg?.source ?? "");
              }}
            >
              {widgetMessages.map((msg) => (
                <option key={msg.id} value={msg.id}>{msg.id}</option>
              ))}
            </select>
          </label>
          <div className="code-editor-shell">
            <CodeMirror
              value={draftSource}
              height="520px"
              theme="light"
              extensions={[javascript({ jsx: true, typescript: true })]}
              basicSetup={{
                autocompletion: true,
                bracketMatching: true,
                closeBrackets: true,
                foldGutter: true,
                highlightActiveLine: true,
                lineNumbers: true,
              }}
              onChange={(value) => setDraftSource(value)}
            />
          </div>
          <button className="save-button" onClick={() => patchSelectedSource(draftSource).catch((err) => setStatus(String(err)))}>
            Save source + hot reload
          </button>
        </section>
      </section>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
