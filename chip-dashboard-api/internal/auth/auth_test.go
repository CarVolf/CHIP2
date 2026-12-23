package auth

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"
)

func TestPasswordHashRoundTrip(t *testing.T) {
	h, err := HashPassword("correct horse battery")
	if err != nil || !strings.HasPrefix(h, "$argon2id$v=19$m=19456,t=2,p=1$") {
		t.Fatalf("hash = %q, %v", h, err)
	}
	if ok, _ := VerifyPassword("correct horse battery", h); !ok {
		t.Error("right password rejected")
	}
	if ok, _ := VerifyPassword("correct horse batterY", h); ok {
		t.Error("wrong password accepted")
	}
	if h2, _ := HashPassword("correct horse battery"); h2 == h {
		t.Error("hashes must be salted")
	}
}

func TestPasswordPolicy(t *testing.T) {
	cases := map[string]bool{
		"short":                  false,
		"aaaaaaaaaaaa":           false,
		"password123":            false,
		"asha.verma-2026":        false, // contains email local part
		"correct horse battery":  true,
		strings.Repeat("x", 129): false,
	}
	for pw, ok := range cases {
		if got := CheckPasswordPolicy(pw, "asha.verma@rj.gov.in") == ""; got != ok {
			t.Errorf("policy(%q) ok=%v, want %v", pw, got, ok)
		}
	}
}

func TestSessionIdleAndAbsoluteExpiry(t *testing.T) {
	m := NewMemory()
	ctx := context.Background()
	u, _ := m.CreateUser(ctx, NewUser{Email: "a@b.in", Status: StatusActive})
	t0 := time.Date(2026, 1, 1, 9, 0, 0, 0, time.UTC)
	_, hash, _ := NewSessionToken()
	m.CreateSession(ctx, Session{TokenHash: hash, UserID: u.ID, CreatedAt: t0, ExpiresAt: t0.Add(SessionAbsolute)})

	if _, err := m.SessionUser(ctx, hash, t0.Add(7*time.Hour), SessionIdle); err != nil {
		t.Fatal("session should be live within the idle window")
	}
	// Activity slid the window: 7h after the last use is still fine…
	if _, err := m.SessionUser(ctx, hash, t0.Add(14*time.Hour), SessionIdle); err != nil {
		t.Fatal("activity should extend the idle window")
	}
	// …but 9h of inactivity ends it.
	if _, err := m.SessionUser(ctx, hash, t0.Add(23*time.Hour+time.Minute), SessionIdle); err != ErrNotFound {
		t.Fatal("idle session should expire")
	}
}

func TestMobileNormalisation(t *testing.T) {
	for in, want := range map[string]string{"+91 98765 43210": "9876543210", "098765-43210": "9876543210", "9876543210": "9876543210"} {
		if got := NormalizeMobile(in); got != want {
			t.Errorf("NormalizeMobile(%q) = %q", in, got)
		}
	}
}

func TestLockoutStartsAfreshAfterExpiry(t *testing.T) {
	m := NewMemory()
	ctx := context.Background()
	hash, err := HashPassword("correct horse battery")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := m.CreateUser(ctx, NewUser{Email: "a@b.in", PasswordHash: hash, Status: StatusActive}); err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 1, 1, 9, 0, 0, 0, time.UTC)
	s := &Service{Store: m, Now: func() time.Time { return now }}
	login := func(pw string, want error) {
		t.Helper()
		if _, err := s.Login(ctx, "a@b.in", pw, "", ""); !errors.Is(err, want) {
			t.Fatalf("login(%q) = %v, want %v", pw, err, want)
		}
	}
	for range MaxFailedLogins {
		login("wrong", ErrInvalidCredentials)
	}
	login("correct horse battery", ErrLocked)

	// After the lock expires, fewer than MaxFailedLogins mistakes are fine.
	now = now.Add(LockoutDuration)
	for range MaxFailedLogins - 1 {
		login("wrong", ErrInvalidCredentials)
	}
	login("correct horse battery", nil)

	// A full run of mistakes still locks.
	for range MaxFailedLogins {
		login("wrong", ErrInvalidCredentials)
	}
	login("correct horse battery", ErrLocked)
}
