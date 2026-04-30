import React from "react";
import { createRoot } from "react-dom/client";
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

const DEFAULT_WIDGET_SOURCE = `export default function DemoWidget(props) {
  const [count, setCount] = React.useState(0);
  return (
    <div style={{ padding: 12, border: "1px solid #94a3b8", borderRadius: 10 }}>
      <strong>Live widget compiled in your browser</strong>
      <p>Count: {count}</p>
      <p>Greeting prop: {props.greeting || "none"}</p>
      <button onClick={() => setCount(count + 1)}>Increment</button>
    </div>
  );
}`;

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

  const createWidget = async () => {
    setStatus("creating widget…");
    const response = await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "widget",
        source: DEFAULT_WIDGET_SOURCE,
        props: { greeting: "created from browser" },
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
    setStatus(`created ${msg.id}`);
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

      <section className="controls">
        <button onClick={() => refresh().catch((err) => setStatus(String(err)))}>Refresh</button>
        <button onClick={() => createWidget().catch((err) => setStatus(String(err)))}>Create sample widget</button>
        <button onClick={() => patchSelectedSource(DEFAULT_WIDGET_SOURCE).catch((err) => setStatus(String(err)))}>Patch valid source</button>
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
                    <WidgetMessage message={message as ChatMessage & { type: "widget" }} host={{ React }} />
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
          <textarea value={draftSource} onChange={(event) => setDraftSource(event.target.value)} spellCheck={false} />
          <button onClick={() => patchSelectedSource(draftSource).catch((err) => setStatus(String(err)))}>
            Save source + hot reload
          </button>
        </section>
      </section>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
