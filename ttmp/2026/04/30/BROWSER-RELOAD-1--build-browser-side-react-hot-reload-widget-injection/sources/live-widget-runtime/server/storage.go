package main

import (
	"errors"
	"fmt"
	"sync"
	"sync/atomic"
	"time"
)

type MessageStore struct {
	mu       sync.RWMutex
	nextID   atomic.Int64
	messages map[string]ChatMessage
	order    []string
}

type EventBus struct {
	mu          sync.Mutex
	subscribers map[chan StreamEvent]struct{}
}

func NewMessageStore() *MessageStore {
	return &MessageStore{
		messages: make(map[string]ChatMessage),
		order:    make([]string, 0),
	}
}

func NewEventBus() *EventBus {
	return &EventBus{subscribers: make(map[chan StreamEvent]struct{})}
}

func (s *MessageStore) nextMessageID() string {
	return fmt.Sprintf("msg-%04d", s.nextID.Add(1))
}

func (s *MessageStore) normalizeAndValidate(msg ChatMessage) (ChatMessage, error) {
	if msg.ID == "" {
		msg.ID = s.nextMessageID()
	}

	if msg.Type == "" {
		msg.Type = TypeText
	}

	switch msg.Type {
	case TypeText:
		// No additional constraints.
	case TypeWidget:
		if msg.Source == "" {
			return msg, errors.New("widget message requires source")
		}
		if msg.WidgetRuntime == nil {
			msg.WidgetRuntime = &WidgetRuntimePolicy{
				TrustLevel:    TrustTrusted,
				AllowlistMode: "strict",
				PermittedApis: []string{"React", "useState", "useEffect", "useMemo", "useCallback", "useRef"},
			}
		}
	default:
		return msg, fmt.Errorf("invalid message type: %s", msg.Type)
	}

	if msg.WidgetRuntime != nil {
		if msg.WidgetRuntime.TrustLevel != TrustTrusted && msg.WidgetRuntime.TrustLevel != TrustUntrusted {
			return msg, errors.New("widgetRuntime.trustLevel must be trusted or untrusted")
		}
		if msg.WidgetRuntime.AllowlistMode != "strict" && msg.WidgetRuntime.AllowlistMode != "allowlist" {
			return msg, errors.New("widgetRuntime.allowlistMode must be strict or allowlist")
		}
	}

	if msg.Text == "" && msg.Type == TypeText {
		msg.Text = ""
	}

	return msg, nil
}

func (s *MessageStore) List() []ChatMessage {
	s.mu.RLock()
	defer s.mu.RUnlock()

	out := make([]ChatMessage, 0, len(s.messages))
	for _, id := range s.order {
		if msg, ok := s.messages[id]; ok {
			out = append(out, msg)
		}
	}
	return out
}

func (s *MessageStore) Get(id string) (ChatMessage, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	msg, ok := s.messages[id]
	return msg, ok
}

func (s *MessageStore) Put(message ChatMessage) (ChatMessage, error) {
	msg, err := s.normalizeAndValidate(message)
	if err != nil {
		return ChatMessage{}, err
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	if _, exists := s.messages[msg.ID]; !exists {
		s.order = append(s.order, msg.ID)
	}
	s.messages[msg.ID] = msg
	return msg, nil
}

func (s *MessageStore) Delete(id string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()

	if _, ok := s.messages[id]; !ok {
		return false
	}
	delete(s.messages, id)

	next := make([]string, 0, len(s.order)-1)
	for _, value := range s.order {
		if value != id {
			next = append(next, value)
		}
	}
	s.order = next
	return true
}

func (s *MessageStore) Seed(msgs ...ChatMessage) error {
	for _, msg := range msgs {
		if _, err := s.Put(msg); err != nil {
			return err
		}
	}
	return nil
}

func (b *EventBus) Subscribe() chan StreamEvent {
	ch := make(chan StreamEvent, 16)

	b.mu.Lock()
	b.subscribers[ch] = struct{}{}
	b.mu.Unlock()

	return ch
}

func (b *EventBus) Unsubscribe(ch chan StreamEvent) {
	b.mu.Lock()
	delete(b.subscribers, ch)
	b.mu.Unlock()
	close(ch)
}

func (b *EventBus) Publish(evt StreamEvent) {
	evt.At = time.Now().UTC()

	b.mu.Lock()
	for sub := range b.subscribers {
		select {
		case sub <- evt:
		default:
			// Drop oldest update if a client cannot keep up, keep broadcaster non-blocking.
		}
	}
	b.mu.Unlock()
}
