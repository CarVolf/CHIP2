package auth

import (
	"context"
	"errors"
	"fmt"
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

// lockoutEnv returns a Service with one active account and a settable clock.
func lockoutEnv(t *testing.T) (s *Service, now *time.Time, login func(ip, pw string, want error)) {
	t.Helper()
	m := NewMemory()
	hash, err := HashPassword(rightPW)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := m.CreateUser(t.Context(), NewUser{Email: "a@b.in", PasswordHash: hash, Status: StatusActive}); err != nil {
		t.Fatal(err)
	}
	clock := time.Date(2026, 1, 1, 9, 0, 0, 0, time.UTC)
	s = &Service{Store: m, Now: func() time.Time { return clock }}
	return s, &clock, func(ip, pw string, want error) {
		t.Helper()
		if _, err := s.Login(t.Context(), "a@b.in", pw, "", ip); !errors.Is(err, want) {
			t.Fatalf("login(%s, %q) = %v, want %v", ip, pw, err, want)
		}
	}
}

const rightPW = "correct horse battery"

func TestLockoutStartsAfreshAfterExpiry(t *testing.T) {
	_, now, login := lockoutEnv(t)
	for range MaxFailedLogins {
		login("192.0.2.1", "wrong", ErrInvalidCredentials)
	}
	*now = now.Add(LockoutDuration - time.Second)
	login("192.0.2.1", rightPW, ErrLocked)
	*now = now.Add(time.Second)
	for range MaxFailedLogins - 1 {
		login("192.0.2.1", "wrong", ErrInvalidCredentials)
	}
	login("192.0.2.1", rightPW, nil)
}

func TestLockoutIsPerNetwork(t *testing.T) {
	_, _, login := lockoutEnv(t)
	for range MaxFailedLogins {
		login("192.0.2.1", "wrong", ErrInvalidCredentials)
	}
	login("192.0.2.1", rightPW, ErrLocked)
	// The owner, elsewhere, still gets in; that doesn't unlock the attacker.
	login("198.51.100.7", rightPW, nil)
	login("192.0.2.1", rightPW, ErrLocked)
}

func TestAccountWideLockout(t *testing.T) {
	s, now, login := lockoutEnv(t)
	u, err := s.Store.UserByEmail(t.Context(), "a@b.in")
	if err != nil {
		t.Fatal(err)
	}
	for n := range MaxAccountFailures {
		if n == MaxAccountFailures-1 {
			login("198.51.100.7", rightPW, nil) // still below the limit
		}
		network := fmt.Sprintf("192.0.2.%d", n/MaxFailedLogins)
		if err := s.Store.RecordLoginFailure(t.Context(), u.ID, network, MaxFailedLogins, *now, now.Add(-LockoutDuration)); err != nil {
			t.Fatal(err)
		}
	}
	login("198.51.100.7", rightPW, ErrLocked)
	*now = now.Add(LockoutDuration)
	login("198.51.100.7", rightPW, nil)
}

func TestClientNetwork(t *testing.T) {
	for in, want := range map[string]string{
		"192.0.2.1": "192.0.2.1", "::ffff:192.0.2.1": "192.0.2.1", "2001:db8:1:2:3::4": "2001:db8:1:2::/64",
		"2001:db8:1:2:ffff::9": "2001:db8:1:2::/64", "fe80::1%en0": "fe80::/64", "": "unknown", "junk": "unknown",
	} {
		if got := clientNetwork(in); got != want {
			t.Errorf("clientNetwork(%q) = %q, want %q", in, got, want)
		}
	}
}
