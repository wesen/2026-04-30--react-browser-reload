import type { ChatMessage } from "./types";

export function isWidgetMessage(message: ChatMessage): message is ChatMessage & { type: "widget"; source: string } {
  return message.type === "widget" && typeof message.source === "string" && message.source.trim().length > 0;
}

export function buildMessage(type: "text", id: string, text: string): ChatMessage;
export function buildMessage(type: "widget", id: string, source: string, props?: Record<string, unknown>): ChatMessage;
export function buildMessage(type: "text" | "widget", id: string, payload: string, props?: Record<string, unknown>): ChatMessage {
  if (type === "widget") {
    return {
      id,
      type,
      source: payload,
      props,
      widgetRuntime: {
        trustLevel: "trusted",
        allowlistMode: "strict",
        permittedApis: ["React", "useState", "useEffect", "useMemo", "useCallback", "useRef"],
      },
    };
  }

  return {
    id,
    type,
    text: payload,
  };
}
