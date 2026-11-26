// Package store keeps actions raised from critical alerts. It is in-memory
// for now: actions are lost on restart. The Store interface is what the HTTP
// layer depends on, so a database-backed implementation can replace it.
package store

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"sort"
	"sync"
	"time"
)

type Geography struct {
	Name  string `json:"name"`
	Level string `json:"level"`
	Value string `json:"value"`
}

type Action struct {
	ID          string    `json:"id"`
	State       string    `json:"state"`
	Program     string    `json:"program"`
	Indicator   string    `json:"indicator"`
	Geography   Geography `json:"geography"`
	InitiatedOn string    `json:"initiatedOn"` // YYYY-MM-DD
	ExpectedBy  string    `json:"expectedBy"`  // YYYY-MM-DD
	Target      string    `json:"target,omitempty"`
	Responsible string    `json:"responsible"`
	Types       []string  `json:"types"`
	OtherText   string    `json:"otherText,omitempty"`
	Status      string    `json:"status"`
	CreatedBy   Creator   `json:"createdBy"`
	CreatedAt   time.Time `json:"createdAt"`
}

type Creator struct {
	ID   int64  `json:"id"`
	Name string `json:"name"`
}

type Store interface {
	CreateAction(ctx context.Context, a Action) (Action, error)
	ListActions(ctx context.Context, state string) ([]Action, error)
}

// MaxActions caps the in-memory store so a misbehaving client cannot grow
// it without bound.
const MaxActions = 10000

type ErrFull struct{}

func (ErrFull) Error() string { return "action store is full" }

type Memory struct {
	mu      sync.RWMutex
	actions []Action
	now     func() time.Time
}

func NewMemory() *Memory { return &Memory{now: time.Now} }

func newID() string {
	b := make([]byte, 8)
	_, _ = rand.Read(b)
	return "act_" + hex.EncodeToString(b)
}

func (m *Memory) CreateAction(_ context.Context, a Action) (Action, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if len(m.actions) >= MaxActions {
		return Action{}, ErrFull{}
	}
	a.ID = newID()
	a.Status = "open"
	a.CreatedAt = m.now().UTC()
	a.Types = append([]string(nil), a.Types...)
	m.actions = append(m.actions, a)
	return a, nil
}

func (m *Memory) ListActions(_ context.Context, state string) ([]Action, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	out := []Action{}
	for _, a := range m.actions {
		if a.State == state {
			out = append(out, a)
		}
	}
	sort.SliceStable(out, func(i, j int) bool { return out[i].CreatedAt.After(out[j].CreatedAt) })
	return out, nil
}
