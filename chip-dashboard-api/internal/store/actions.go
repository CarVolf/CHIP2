// Package store keeps actions raised from critical alerts. Postgres is used
// in production; tests use the in-memory version.
package store

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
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
	// Set while the action is done.
	ClosedBy *Creator   `json:"closedBy,omitempty"`
	ClosedAt *time.Time `json:"closedAt,omitempty"`
}

// Action statuses.
const (
	StatusOpen = "open"
	StatusDone = "done"
)

var ErrNotFound = errors.New("action not found")

type Creator struct {
	ID   int64  `json:"id"`
	Name string `json:"name"`
}

type Store interface {
	CreateAction(ctx context.Context, a Action) (Action, error)
	// ListActions returns a state's actions, open ones first and then newest
	// first, up to MaxListed.
	ListActions(ctx context.Context, state string) ([]Action, error)
	// Action returns one of a state's actions, or ErrNotFound.
	Action(ctx context.Context, state, id string) (Action, error)
	// SetActionStatus marks an action done (recording by and at) or open
	// again. Setting the status it already has changes nothing, so a repeated
	// request keeps the original closer.
	SetActionStatus(ctx context.Context, state, id, status string, by Creator, at time.Time) (Action, error)
}

const MaxListed = 500

// prepare fills in what the store decides for a new action. Times are cut to
// the microseconds Postgres keeps, so a created action equals a listed one.
func prepare(a Action, now time.Time) Action {
	a.ID = newID()
	a.Status = StatusOpen
	a.CreatedAt = now.UTC().Truncate(time.Microsecond)
	a.Types = append([]string(nil), a.Types...)
	return a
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
	a = prepare(a, m.now())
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
	sort.SliceStable(out, func(i, j int) bool {
		if oi, oj := out[i].Status == StatusOpen, out[j].Status == StatusOpen; oi != oj {
			return oi
		}
		return out[i].CreatedAt.After(out[j].CreatedAt)
	})
	return out[:min(len(out), MaxListed)], nil
}

func (m *Memory) Action(_ context.Context, state, id string) (Action, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	for _, a := range m.actions {
		if a.State == state && a.ID == id {
			return a, nil
		}
	}
	return Action{}, ErrNotFound
}

func (m *Memory) SetActionStatus(_ context.Context, state, id, status string, by Creator, at time.Time) (Action, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for i := range m.actions {
		a := &m.actions[i]
		if a.State != state || a.ID != id {
			continue
		}
		if a.Status != status {
			a.Status, a.ClosedBy, a.ClosedAt = status, nil, nil
			if status == StatusDone {
				at = at.UTC().Truncate(time.Microsecond)
				a.ClosedBy, a.ClosedAt = &by, &at
			}
		}
		return *a, nil
	}
	return Action{}, ErrNotFound
}
