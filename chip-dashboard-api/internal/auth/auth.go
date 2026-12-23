// Package auth handles dashboard accounts: registration (pending until a
// State Admin approves), email + password login, and server-side sessions.
package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"time"
)

// Roles a dashboard user can hold (from the prototype's dashboard users).
var Roles = []string{
	"State Admin",
	"District Health Officer",
	"Taluk Health Officer",
	"Program Officer",
	"Data Manager",
	"M&E Officer",
}

const AdminRole = "State Admin"

type Status string

const (
	StatusPending  Status = "pending"
	StatusActive   Status = "active"
	StatusInactive Status = "inactive"
	StatusRejected Status = "rejected"
)

type User struct {
	ID          int64      `json:"id"`
	Email       string     `json:"email"`
	Name        string     `json:"name"`
	Mobile      string     `json:"mobile"`
	Role        string     `json:"role"`
	State       string     `json:"state"`
	District    string     `json:"district"`
	EmployeeID  string     `json:"employeeId"`
	Status      Status     `json:"status"`
	CreatedAt   time.Time  `json:"createdAt"`
	LastLoginAt *time.Time `json:"lastLoginAt,omitempty"`

	passwordHash string
}

func (u *User) IsAdmin() bool { return u.Status == StatusActive && u.Role == AdminRole }

// NewUser is what registration (or the admin CLI) stores.
type NewUser struct {
	Email, Name, Mobile, Role, State, District, EmployeeID string
	PasswordHash                                           string
	Status                                                 Status
}

var (
	ErrNotFound   = errors.New("not found")
	ErrEmailTaken = errors.New("email already registered")
)

// Store is the persistence the auth flows need. Postgres implements it in
// production; tests use the in-memory version.
type Store interface {
	CreateUser(ctx context.Context, u NewUser) (*User, error)
	UserByEmail(ctx context.Context, email string) (*User, error)
	UserByID(ctx context.Context, id int64) (*User, error)
	ListUsers(ctx context.Context, state string, status Status) ([]User, error)
	ReviewUser(ctx context.Context, id int64, status Status, role string, reviewer int64) (*User, error)

	// LoginFailures returns how many wrong passwords the account has had
	// since the given time: from one network, and from all networks together.
	LoginFailures(ctx context.Context, id int64, network string, since time.Time) (fromNetwork, total int, err error)
	// RecordLoginFailure counts a wrong password from a network. The count
	// restarts if that network's last failure was at or before since, and
	// stops at maxPerNetwork so one network can't use up the account's total.
	RecordLoginFailure(ctx context.Context, id int64, network string, maxPerNetwork int, now, since time.Time) error
	// RecordLoginSuccess also forgets that network's failures (only).
	RecordLoginSuccess(ctx context.Context, id int64, network string, at time.Time) error

	CreateSession(ctx context.Context, s Session) error
	// SessionUser returns the user for a live session and slides its idle
	// expiry forward; expired sessions return ErrNotFound.
	SessionUser(ctx context.Context, tokenHash []byte, now time.Time, idle time.Duration) (*User, error)
	DeleteSession(ctx context.Context, tokenHash []byte) error
	DeleteUserSessions(ctx context.Context, userID int64) error
}

type Session struct {
	TokenHash []byte
	UserID    int64
	CreatedAt time.Time
	ExpiresAt time.Time // absolute expiry
	UserAgent string
	IP        string
}

// NewSessionToken returns a random token for the cookie and the hash to store.
func NewSessionToken() (token string, hash []byte, err error) {
	b := make([]byte, 32)
	if _, err = rand.Read(b); err != nil {
		return "", nil, err
	}
	token = base64.RawURLEncoding.EncodeToString(b)
	return token, HashToken(token), nil
}

func HashToken(token string) []byte {
	h := sha256.Sum256([]byte(token))
	return h[:]
}
