import React from "react";
import type { ChatMessage } from "./types";

interface UntrustedWidgetFrameProps {
  message: ChatMessage & { type: "widget"; source?: string };
  onError?: (msg: string) => void;
  style?: React.CSSProperties;
}

const IFRAME_SRC = "about:blank";

export function UntrustedWidgetFrame({ message, onError, style }: UntrustedWidgetFrameProps) {
  const ref = React.useRef<HTMLIFrameElement | null>(null);

  React.useEffect(() => {
    const frame = ref.current;
    if (!frame?.contentWindow) {
      onError?.("Unable to initialize sandbox iframe.");
      return;
    }

    const doc = frame.contentDocument;
    if (!doc) {
      onError?.("Iframe document unavailable.");
      return;
    }

    // Minimal, non-executing bootstrap for now: placeholder transport layer only.
    // A later step can wire a dedicated mini-app HTML bundle that receives widget source
    // over postMessage and performs compile/render in the sandbox origin itself.
    doc.open();
    doc.write(`<!doctype html>
      <html>
        <body>
          <div id="root"></div>
          <pre id="fallback">Untrusted widget payload received (sandbox placeholder).</pre>
          <script>
            window.addEventListener('message', (ev) => {
              const root = document.getElementById('fallback');
              if (root && typeof ev?.data === 'object' && ev.data?.type === 'widget-source') {
                root.textContent = 'source bytes: ' + String(ev.data.source?.length || 0);
              }
            }, false);
          </script>
        </body>
      </html>`);
    doc.close();

    frame.contentWindow?.postMessage(
      {
        type: "widget-source",
        source: message.source ?? "",
      },
      "*",
    );
  }, [message.id, message.source, onError]);

  return (
    <iframe
      ref={ref}
      src={IFRAME_SRC}
      sandbox="allow-scripts"
      style={
        style ?? {
          border: "1px solid #ddd",
          borderRadius: 8,
          width: "100%",
          minHeight: 120,
        }
      }
      title={`widget-sandbox-${message.id}`}
    />
  );
}
