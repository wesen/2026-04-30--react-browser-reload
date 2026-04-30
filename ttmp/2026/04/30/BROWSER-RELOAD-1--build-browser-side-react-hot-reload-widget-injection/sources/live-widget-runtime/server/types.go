package main

import "time"

// Message payload mirrors the front-end runtime contract for quick integration and testing.
//
// Note: This is intentionally small and permissive:
// - text messages do not require source
// - widget messages should include source and optional runtime policy
// - props are left as a generic map for UI-specific values
type WidgetTrustLevel string

const (
	TrustTrusted   WidgetTrustLevel = "trusted"
	TrustUntrusted WidgetTrustLevel = "untrusted"
)

const (
	TypeText   = "text"
	TypeWidget = "widget"
)

// ChatMessage models the payload used by the live widget runtime.
type ChatMessage struct {
	ID            string               `json:"id"`
	Type          string               `json:"type"`
	Text          string               `json:"text,omitempty"`
	Source        string               `json:"source,omitempty"`
	Props         map[string]any       `json:"props,omitempty"`
	WidgetRuntime *WidgetRuntimePolicy `json:"widgetRuntime,omitempty"`
}

type WidgetRuntimePolicy struct {
	TrustLevel    WidgetTrustLevel `json:"trustLevel"`
	AllowlistMode string           `json:"allowlistMode"`
	PermittedApis []string         `json:"permittedApis,omitempty"`
	SourceHash    string           `json:"sourceHash,omitempty"`
}

type MessageEvent string

const (
	MessageCreated MessageEvent = "created"
	MessageUpdated MessageEvent = "updated"
	MessageDeleted MessageEvent = "deleted"
)

// SSE payload forwarded on /api/stream.
type StreamEvent struct {
	Type      MessageEvent `json:"type"`
	MessageID string       `json:"messageId"`
	Message   ChatMessage  `json:"message"`
	At        time.Time    `json:"at"`
}
