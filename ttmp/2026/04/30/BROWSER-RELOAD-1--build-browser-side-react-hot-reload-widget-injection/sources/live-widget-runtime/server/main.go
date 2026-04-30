package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

type server struct {
	store      *MessageStore
	bus        *EventBus
	staticRoot string
}

func defaultWidgetRuntime() *WidgetRuntimePolicy {
	return &WidgetRuntimePolicy{
		TrustLevel:    TrustTrusted,
		AllowlistMode: "strict",
		PermittedApis: []string{"React", "useState", "useEffect", "useMemo", "useCallback", "useRef"},
	}
}

func newServer(staticRoot string) *server {
	st := NewMessageStore()
	bus := NewEventBus()

	if err := st.Seed(
		ChatMessage{
			Type:   TypeText,
			ID:     "welcome-001",
			Text:   "Widget runtime harness server is running.",
			Source: "",
		},
		ChatMessage{
			Type: TypeWidget,
			ID:   "widget-001",
			Source: `export default function DemoWidget(props) {
  const [count, setCount] = React.useState(0);
  return (
    <section className="demo-widget counter-widget">
      <div>
        <p className="widget-kicker">Interactive TSX</p>
        <h3>Live widget compiled in your browser</h3>
        <p>Greeting prop: {props.greeting || "none"}</p>
      </div>
      <button className="primary-action" onClick={() => setCount(count + 1)}>Count: {count}</button>
    </section>
  );
}`,
			WidgetRuntime: defaultWidgetRuntime(),
			Props: map[string]any{
				"greeting": "from seeded widget",
			},
		},
		ChatMessage{
			Type: TypeWidget,
			ID:   "widget-002",
			Source: `export default function MetricsWidget(props) {
  const stats = [["Revenue", "$" + (props.revenue || 128400).toLocaleString(), "+18%"], ["Conversion", (props.conversion || 7.8) + "%", "+2.1%"], ["Latency", (props.latency || 142) + "ms", "-24ms"]];
  return (
    <section className="demo-widget metrics-widget">
      <p className="widget-kicker">Operations pulse</p>
      <h3>Quarterly launch room</h3>
      <div className="metric-grid">
        {stats.map(([label, value, delta]) => <div className="metric-card" key={label}><span>{label}</span><strong>{value}</strong><em>{delta}</em></div>)}
      </div>
    </section>
  );
}`,
			WidgetRuntime: defaultWidgetRuntime(),
			Props:         map[string]any{"revenue": 128400, "conversion": 7.8, "latency": 142},
		},
		ChatMessage{
			Type: TypeWidget,
			ID:   "widget-003",
			Source: `export default function SparklineWidget() {
  const values = [12, 18, 14, 24, 31, 27, 36, 48, 44, 58];
  const max = Math.max(...values);
  return (
    <section className="demo-widget spark-widget">
      <p className="widget-kicker">Realtime traffic</p>
      <h3>Requests per minute</h3>
      <div className="bars">{values.map((value, index) => <i key={index} style={{ height: 24 + (value / max) * 86 }} title={String(value)} />)}</div>
      <strong>{values.at(-1)}k rpm</strong>
    </section>
  );
}`,
			WidgetRuntime: defaultWidgetRuntime(),
		},
		ChatMessage{
			Type: TypeWidget,
			ID:   "widget-004",
			Source: `export default function TodoWidget() {
  const [items, setItems] = React.useState([{ text: "Serve Go API", done: true }, { text: "Compile TSX in browser", done: true }, { text: "Ship polished demo", done: false }]);
  return (
    <section className="demo-widget todo-widget">
      <p className="widget-kicker">Launch checklist</p>
      <h3>Runtime readiness</h3>
      {items.map((item, index) => <label className="todo-row" key={item.text}><input type="checkbox" checked={item.done} onChange={() => setItems(items.map((candidate, i) => i === index ? { ...candidate, done: !candidate.done } : candidate))} /><span>{item.text}</span></label>)}
    </section>
  );
}`,
			WidgetRuntime: defaultWidgetRuntime(),
		},
		ChatMessage{
			Type: TypeWidget,
			ID:   "widget-005",
			Source: `import { Card, Button, Stack, Badge } from "@live/base";
import { MetricGrid } from "@live/charts";

export default function ImportedBaseWidget(props) {
  const [region, setRegion] = React.useState(props.region || "EU");
  const items = [["Region", region, "live"], ["Widgets", "base", "import"], ["Runtime", "blob", "esm"]];
  return <Card title="Imported base widgets"><Stack gap={10}><Badge>@live/base</Badge><MetricGrid items={items} /><Button onClick={() => setRegion(region === "EU" ? "US" : "EU")}>Toggle region</Button></Stack></Card>;
}`,
			WidgetRuntime: defaultWidgetRuntime(),
			Props:         map[string]any{"region": "EU"},
		},
	); err != nil {
		panic(err)
	}

	return &server{store: st, bus: bus, staticRoot: staticRoot}
}

func main() {
	addrEnv := getEnv("WIDGET_SERVER_ADDR", ":8484")

	flag.Usage = func() {
		out := flag.CommandLine.Output()
		_, _ = fmt.Fprintln(out, "Live widget runtime server")
		_, _ = fmt.Fprintln(out, "Usage:")
		_, _ = fmt.Fprintln(out, "  go run . [flags]")
		_, _ = fmt.Fprintln(out)
		_, _ = fmt.Fprintln(out, "Flags:")
		flag.PrintDefaults()
		_, _ = fmt.Fprintln(out, "")
		_, _ = fmt.Fprintln(out, "Environment variable fallbacks:")
		_, _ = fmt.Fprintln(out, "  WIDGET_SERVER_ADDR (default: :8484)")
		_, _ = fmt.Fprintln(out, "  WIDGET_SERVER_STATIC_DIR (default: ./web)")
		_, _ = fmt.Fprintln(out, "  WIDGET_ESBUILD_WASM (optional explicit path to esbuild.wasm)")
	}

	addr := flag.String("addr", addrEnv, "listen address for server, e.g. :8484")
	helper := flag.Bool("help", false, "show usage")
	flag.Parse()
	if *helper {
		flag.Usage()
		return
	}

	staticRoot := getEnv("WIDGET_SERVER_STATIC_DIR", filepath.Join("web"))
	s := newServer(staticRoot)

	mux := http.NewServeMux()

	mux.HandleFunc("GET /healthz", s.handleHealthz)
	mux.HandleFunc("GET /api/messages", s.handleMessagesList)
	mux.HandleFunc("POST /api/messages", s.handleMessagesCreate)
	mux.HandleFunc("GET /api/messages/{id}", s.handleMessageGet)
	mux.HandleFunc("PUT /api/messages/{id}", s.handleMessagePut)
	mux.HandleFunc("DELETE /api/messages/{id}", s.handleMessageDelete)
	mux.HandleFunc("PATCH /api/messages/{id}/source", s.handleMessageSourcePatch)
	mux.HandleFunc("GET /api/stream", s.handleStream)
	mux.HandleFunc("GET /esbuild.wasm", s.handleEsbuildWasm)

	mux.Handle("GET /", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		spaFileServer(s.staticRoot).ServeHTTP(w, r)
	}))

	log.Printf("Starting widget server on %s", *addr)
	log.Printf("Serving static from: %s", s.staticRoot)
	if err := http.ListenAndServe(*addr, mux); err != nil {
		log.Fatal(err)
	}
}

func (s *server) handleHealthz(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"status": "ok",
		"time":   time.Now().UTC().Format(time.RFC3339),
	})
}

func (s *server) handleMessagesList(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"messages": s.store.List(),
	})
}

func (s *server) handleMessagesCreate(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	var payload ChatMessage
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON")
		return
	}
	msg, err := s.store.Put(payload)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	go s.bus.Publish(StreamEvent{Type: MessageCreated, MessageID: msg.ID, Message: msg})
	writeJSON(w, http.StatusCreated, msg)
}

func (s *server) handleMessageGet(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	id := r.PathValue("id")
	msg, ok := s.store.Get(id)
	if !ok {
		writeError(w, http.StatusNotFound, "message not found")
		return
	}
	writeJSON(w, http.StatusOK, msg)
}

func (s *server) handleMessagePut(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPut {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	id := r.PathValue("id")
	_, exists := s.store.Get(id)
	if !exists {
		writeError(w, http.StatusNotFound, "message not found")
		return
	}
	var payload ChatMessage
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON")
		return
	}
	payload.ID = id

	msg, err := s.store.Put(payload)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	go s.bus.Publish(StreamEvent{Type: MessageUpdated, MessageID: msg.ID, Message: msg})
	writeJSON(w, http.StatusOK, msg)
}

func (s *server) handleMessageDelete(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodDelete {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	id := r.PathValue("id")
	msg, ok := s.store.Get(id)
	if !ok {
		writeError(w, http.StatusNotFound, "message not found")
		return
	}

	if !s.store.Delete(id) {
		writeError(w, http.StatusInternalServerError, "failed to delete message")
		return
	}

	go s.bus.Publish(StreamEvent{Type: MessageDeleted, MessageID: id, Message: msg})
	w.WriteHeader(http.StatusNoContent)
}

func (s *server) handleMessageSourcePatch(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPatch {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	id := r.PathValue("id")
	current, ok := s.store.Get(id)
	if !ok {
		writeError(w, http.StatusNotFound, "message not found")
		return
	}
	if current.Type != TypeWidget {
		writeError(w, http.StatusBadRequest, "only widget messages allow source updates")
		return
	}

	var patch struct {
		Source string `json:"source"`
	}
	if err := json.NewDecoder(r.Body).Decode(&patch); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON")
		return
	}
	if strings.TrimSpace(patch.Source) == "" {
		writeError(w, http.StatusBadRequest, "source cannot be empty")
		return
	}
	current.Source = patch.Source

	msg, err := s.store.Put(current)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	go s.bus.Publish(StreamEvent{Type: MessageUpdated, MessageID: msg.ID, Message: msg})
	writeJSON(w, http.StatusOK, msg)
}

func (s *server) handleStream(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")
	w.WriteHeader(http.StatusOK)

	f, ok := w.(http.Flusher)
	if !ok {
		writeError(w, http.StatusInternalServerError, "streaming unsupported")
		return
	}

	subscriber := s.bus.Subscribe()
	defer s.bus.Unsubscribe(subscriber)

	writeSSE(w, "connected", fmt.Sprintf("%d", len(s.store.List())))
	f.Flush()

	for {
		select {
		case <-r.Context().Done():
			return
		case evt := <-subscriber:
			payload, err := json.Marshal(evt)
			if err != nil {
				writeSSE(w, "error", err.Error())
				f.Flush()
				continue
			}
			writeSSE(w, "message", string(payload))
			f.Flush()
		case <-time.After(20 * time.Second):
			// Keep connection alive for proxies.
			writeSSE(w, ":", "keep-alive")
			f.Flush()
		}
	}
}

func (s *server) handleEsbuildWasm(w http.ResponseWriter, r *http.Request) {
	candidates := []string{
		os.Getenv("WIDGET_ESBUILD_WASM"),
		filepath.Join(s.staticRoot, "esbuild.wasm"),
		filepath.Join("..", "node_modules", "esbuild-wasm", "esbuild.wasm"),
		filepath.Join("node_modules", "esbuild-wasm", "esbuild.wasm"),
	}

	for _, candidate := range candidates {
		if candidate == "" {
			continue
		}
		if info, err := os.Stat(candidate); err == nil && !info.IsDir() {
			w.Header().Set("Content-Type", "application/wasm")
			http.ServeFile(w, r, candidate)
			return
		}
	}

	writeError(w, http.StatusNotFound, "esbuild.wasm not found; run `pnpm build` from sources/live-widget-runtime or set WIDGET_ESBUILD_WASM")
}

func writeSSE(w http.ResponseWriter, event string, data string) {
	if event == ":" {
		_, _ = fmt.Fprintf(w, ": %s\n\n", data)
		return
	}
	_, _ = fmt.Fprintf(w, "event: %s\n", event)
	_, _ = fmt.Fprintf(w, "data: %s\n\n", data)
}

func spaFileServer(root string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		clean := filepath.Clean(r.URL.Path)
		if strings.Contains(clean, "..") {
			writeError(w, http.StatusBadRequest, "invalid path")
			return
		}

		// The built React app lives under web/app. Vite generates app/index.html with
		// the correct hashed JS and CSS asset links. Serve it for / and for SPA fallback.
		appIndex := filepath.Join(root, "app", "index.html")
		if clean == "/" && fileExists(appIndex) {
			http.ServeFile(w, r, appIndex)
			return
		}

		requestedPath := filepath.Join(root, strings.TrimPrefix(clean, "/"))
		if fileExists(requestedPath) {
			http.ServeFile(w, r, requestedPath)
			return
		}

		if fileExists(appIndex) {
			http.ServeFile(w, r, appIndex)
			return
		}

		fallbackIndex := filepath.Join(root, "index.html")
		if fileExists(fallbackIndex) {
			http.ServeFile(w, r, fallbackIndex)
			return
		}

		writeError(w, http.StatusNotFound, "demo app not built; run `pnpm build` from sources/live-widget-runtime")
	})
}

func fileExists(path string) bool {
	info, err := os.Stat(path)
	return err == nil && !info.IsDir()
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(body); err != nil {
		log.Printf("failed to write JSON response: %v", err)
	}
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]any{"error": message})
}

func getEnv(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}
