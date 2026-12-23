package auth

import (
	"context"
	"sort"
	"strings"
	"sync"
	"time"
)

// Memory is an in-process Store for tests. It mirrors the Postgres
// semantics (case-insensitive unique email, idle + absolute session expiry).
type Memory struct {
	mu       sync.Mutex
	nextID   int64
	users    map[int64]*User
	sessions map[string]*memSession
}

type memSession struct {
	Session
	lastSeen time.Time
}

func NewMemory() *Memory {
	return &Memory{users: map[int64]*User{}, sessions: map[string]*memSession{}}
}

func clone(u *User) *User { c := *u; return &c }

func (m *Memory) CreateUser(_ context.Context, n NewUser) (*User, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, u := range m.users {
		if strings.EqualFold(u.Email, strings.TrimSpace(n.Email)) {
			return nil, ErrEmailTaken
		}
	}
	m.nextID++
	u := &User{ID: m.nextID, Email: strings.TrimSpace(n.Email), Name: n.Name, Mobile: n.Mobile, Role: n.Role, State: n.State,
		District: n.District, EmployeeID: n.EmployeeID, Status: n.Status, CreatedAt: time.Now(), passwordHash: n.PasswordHash}
	m.users[u.ID] = u
	return clone(u), nil
}

func (m *Memory) UserByEmail(_ context.Context, email string) (*User, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, u := range m.users {
		if strings.EqualFold(u.Email, strings.TrimSpace(email)) {
			return clone(u), nil
		}
	}
	return nil, ErrNotFound
}

func (m *Memory) UserByID(_ context.Context, id int64) (*User, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if u, ok := m.users[id]; ok {
		return clone(u), nil
	}
	return nil, ErrNotFound
}

func (m *Memory) ListUsers(_ context.Context, state string, status Status) ([]User, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := []User{}
	for _, u := range m.users {
		if u.State == state && (status == "" || u.Status == status) {
			out = append(out, *u)
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ID > out[j].ID })
	return out, nil
}

func (m *Memory) ReviewUser(_ context.Context, id int64, status Status, role string, _ int64) (*User, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	u, ok := m.users[id]
	if !ok {
		return nil, ErrNotFound
	}
	u.Status = status
	if role != "" {
		u.Role = role
	}
	u.failedLogins, u.lockedUntil = 0, nil
	return clone(u), nil
}

func (m *Memory) RecordLoginFailure(_ context.Context, id int64, maxFailures int, now, lockUntil time.Time) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if u, ok := m.users[id]; ok {
		if u.lockedUntil != nil && !now.Before(*u.lockedUntil) {
			u.failedLogins, u.lockedUntil = 0, nil
		}
		u.failedLogins++
		if u.failedLogins >= maxFailures {
			t := lockUntil
			u.lockedUntil = &t
		}
	}
	return nil
}

func (m *Memory) RecordLoginSuccess(_ context.Context, id int64, at time.Time) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if u, ok := m.users[id]; ok {
		u.failedLogins, u.lockedUntil = 0, nil
		t := at
		u.LastLoginAt = &t
	}
	return nil
}

func (m *Memory) CreateSession(_ context.Context, s Session) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.sessions[string(s.TokenHash)] = &memSession{Session: s, lastSeen: s.CreatedAt}
	return nil
}

func (m *Memory) SessionUser(_ context.Context, tokenHash []byte, now time.Time, idle time.Duration) (*User, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	s, ok := m.sessions[string(tokenHash)]
	if !ok || !now.Before(s.ExpiresAt) || !s.lastSeen.After(now.Add(-idle)) {
		return nil, ErrNotFound
	}
	s.lastSeen = now
	u, ok := m.users[s.UserID]
	if !ok {
		return nil, ErrNotFound
	}
	return clone(u), nil
}

func (m *Memory) DeleteSession(_ context.Context, tokenHash []byte) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	delete(m.sessions, string(tokenHash))
	return nil
}

func (m *Memory) DeleteUserSessions(_ context.Context, userID int64) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	for k, s := range m.sessions {
		if s.UserID == userID {
			delete(m.sessions, k)
		}
	}
	return nil
}
