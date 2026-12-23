package auth

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"net/url"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
)

// TestPostgresStore runs the Store contract against a real Postgres. It
// creates a throwaway database and drops it afterwards. Skipped unless
// TEST_DATABASE_URL points at a server where the user may CREATE DATABASE.
func TestPostgresStore(t *testing.T) {
	base := os.Getenv("TEST_DATABASE_URL")
	if base == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	admin, err := pgx.Connect(ctx, base)
	if err != nil {
		t.Fatal(err)
	}
	defer admin.Close(ctx)
	b := make([]byte, 4)
	_, _ = rand.Read(b)
	name := "chip_test_" + hex.EncodeToString(b)
	if _, err := admin.Exec(ctx, "CREATE DATABASE "+name); err != nil {
		t.Fatal(err)
	}
	defer admin.Exec(ctx, "DROP DATABASE "+name+" WITH (FORCE)") //nolint:errcheck

	u, _ := url.Parse(base)
	u.Path = "/" + name
	db, err := OpenPostgres(ctx, u.String())
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	// Migrations are idempotent.
	if err := db.migrate(ctx); err != nil {
		t.Fatalf("re-running migrations: %v", err)
	}

	hash, _ := HashPassword("correct horse battery")
	user, err := db.CreateUser(ctx, NewUser{Email: "Asha@RJ.gov.in", PasswordHash: hash, Name: "Asha", Mobile: "9876543210",
		Role: "Program Officer", State: "rajasthan", District: "Jaipur", EmployeeID: "RJ-1", Status: StatusPending})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := db.CreateUser(ctx, NewUser{Email: "asha@rj.gov.in", PasswordHash: hash, Status: StatusPending}); !errors.Is(err, ErrEmailTaken) {
		t.Fatalf("duplicate (case-insensitive) email: %v", err)
	}
	got, err := db.UserByEmail(ctx, "ASHA@rj.gov.in")
	if err != nil || got.ID != user.ID || got.passwordHash != hash || got.Status != StatusPending {
		t.Fatalf("UserByEmail = %+v, %v", got, err)
	}
	if _, err := db.UserByEmail(ctx, "ghost@rj.gov.in"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("missing user: %v", err)
	}

	list, _ := db.ListUsers(ctx, "rajasthan", StatusPending)
	if len(list) != 1 {
		t.Fatalf("pending list = %d", len(list))
	}
	if l, _ := db.ListUsers(ctx, "karnataka", ""); len(l) != 0 {
		t.Fatalf("other state list = %d", len(l))
	}

	// Lockout after N failures.
	failAt := time.Now()
	lock := failAt.Add(LockoutDuration)
	for i := 0; i < MaxFailedLogins; i++ {
		if err := db.RecordLoginFailure(ctx, user.ID, MaxFailedLogins, failAt, lock); err != nil {
			t.Fatal(err)
		}
	}
	got, _ = db.UserByID(ctx, user.ID)
	if got.failedLogins != MaxFailedLogins || got.lockedUntil == nil {
		t.Fatalf("after failures: failed=%d locked=%v", got.failedLogins, got.lockedUntil)
	}

	// Once the lock has expired, counting starts again from one…
	later := lock.Add(time.Minute)
	fail := func() *User {
		t.Helper()
		if err := db.RecordLoginFailure(ctx, user.ID, MaxFailedLogins, later, later.Add(LockoutDuration)); err != nil {
			t.Fatal(err)
		}
		u, err := db.UserByID(ctx, user.ID)
		if err != nil {
			t.Fatal(err)
		}
		return u
	}
	for i := 1; i < MaxFailedLogins; i++ {
		if got = fail(); got.failedLogins != i || got.lockedUntil != nil {
			t.Fatalf("failure %d after expiry: failed=%d locked=%v", i, got.failedLogins, got.lockedUntil)
		}
	}
	// …and a full run of failures locks it again.
	if got = fail(); got.failedLogins != MaxFailedLogins || got.lockedUntil == nil || !got.lockedUntil.After(later) {
		t.Fatalf("second lockout: failed=%d locked=%v", got.failedLogins, got.lockedUntil)
	}

	// Approval clears the lock and confirms the role.
	got, err = db.ReviewUser(ctx, user.ID, StatusActive, "District Health Officer", user.ID)
	if err != nil || got.Status != StatusActive || got.Role != "District Health Officer" || got.lockedUntil != nil {
		t.Fatalf("ReviewUser = %+v, %v", got, err)
	}

	// Sessions: live, slides, idles out, deletes.
	now := time.Now().UTC().Truncate(time.Second)
	_, h1, _ := NewSessionToken()
	if err := db.CreateSession(ctx, Session{TokenHash: h1, UserID: user.ID, CreatedAt: now, ExpiresAt: now.Add(SessionAbsolute)}); err != nil {
		t.Fatal(err)
	}
	if su, err := db.SessionUser(ctx, h1, now.Add(time.Hour), SessionIdle); err != nil || su.ID != user.ID {
		t.Fatalf("SessionUser = %v, %v", su, err)
	}
	if _, err := db.SessionUser(ctx, h1, now.Add(time.Hour+SessionIdle+time.Minute), SessionIdle); !errors.Is(err, ErrNotFound) {
		t.Fatalf("idle session should be gone: %v", err)
	}
	_, h2, _ := NewSessionToken()
	db.CreateSession(ctx, Session{TokenHash: h2, UserID: user.ID, CreatedAt: now, ExpiresAt: now.Add(SessionAbsolute)})
	if err := db.DeleteUserSessions(ctx, user.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := db.SessionUser(ctx, h2, now.Add(time.Minute), SessionIdle); !errors.Is(err, ErrNotFound) {
		t.Fatalf("deleted session still live: %v", err)
	}
	if err := db.RecordLoginSuccess(ctx, user.ID, now); err != nil {
		t.Fatal(err)
	}
	got, _ = db.UserByID(ctx, user.ID)
	if got.LastLoginAt == nil || got.failedLogins != 0 {
		t.Fatalf("after success: %+v", got)
	}
}
