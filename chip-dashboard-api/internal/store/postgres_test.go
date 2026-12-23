package store

import (
	"context"
	"errors"
	"reflect"
	"testing"
	"time"

	"github.com/sufiyanKB/chip-2.0/chip-dashboard-api/internal/auth"
	"github.com/sufiyanKB/chip-2.0/chip-dashboard-api/internal/db/dbtest"
)

// TestPostgresActions needs TEST_DATABASE_URL (see dbtest).
func TestPostgresActions(t *testing.T) {
	pool := dbtest.New(t)
	ctx := context.Background()
	u, err := auth.NewPostgres(pool).CreateUser(ctx, auth.NewUser{Email: "asha@rj.gov.in", Name: "Asha", Status: auth.StatusActive})
	if err != nil {
		t.Fatal(err)
	}
	in := Action{
		State: "rajasthan", Program: "dhs", Indicator: "Households surveyed", Geography: Geography{Name: "Jaipur", Level: "District", Value: "59%"},
		InitiatedOn: "2026-08-03", ExpectedBy: "2026-12-31", Target: "80%", Responsible: "Taluk CHO",
		Types: []string{"Data quality improvement", "Other"}, OtherText: "Visit the \"PHC\"", CreatedBy: Creator{ID: u.ID, Name: "Asha"},
	}
	first, err := NewPostgres(pool).CreateAction(ctx, in)
	if err != nil {
		t.Fatal(err)
	}
	second, err := NewPostgres(pool).CreateAction(ctx, in)
	if err != nil {
		t.Fatal(err)
	}
	other := in
	other.State = "karnataka"
	if _, err := NewPostgres(pool).CreateAction(ctx, other); err != nil {
		t.Fatal(err)
	}

	// A new store (as after a restart) sees exactly what was returned, newest first.
	got, err := NewPostgres(pool).ListActions(ctx, "rajasthan")
	if err != nil {
		t.Fatal(err)
	}
	if want := []Action{second, first}; !reflect.DeepEqual(got, want) {
		t.Errorf("ListActions =\n%+v\nwant\n%+v", got, want)
	}
	if got, err := NewPostgres(pool).ListActions(ctx, "maharashtra"); err != nil || got == nil || len(got) != 0 {
		t.Errorf("empty state = %v, %v; want an empty, non-nil list", got, err)
	}

	// Closing records who and when; repeating it changes nothing.
	st := NewPostgres(pool)
	at := time.Date(2026, 12, 23, 9, 0, 0, 0, time.UTC)
	want := second
	want.Status, want.ClosedBy, want.ClosedAt = StatusDone, &Creator{ID: u.ID, Name: "Asha"}, &at
	for _, when := range []time.Time{at, at.Add(time.Hour)} {
		if got, err := st.SetActionStatus(ctx, "rajasthan", second.ID, StatusDone, Creator{ID: u.ID}, when); err != nil || !reflect.DeepEqual(got, want) {
			t.Fatalf("close = %+v, %v; want %+v", got, err, want)
		}
	}
	// Open actions are listed before done ones, even if older.
	if got, err := st.ListActions(ctx, "rajasthan"); err != nil || !reflect.DeepEqual(got, []Action{first, want}) {
		t.Fatalf("list after closing = %+v, %v", got, err)
	}
	if got, err := st.SetActionStatus(ctx, "rajasthan", second.ID, StatusOpen, Creator{ID: u.ID}, at); err != nil || !reflect.DeepEqual(got, second) {
		t.Fatalf("reopen = %+v, %v; want %+v", got, err, second)
	}
	if _, err := st.SetActionStatus(ctx, "karnataka", second.ID, StatusDone, Creator{ID: u.ID}, at); !errors.Is(err, ErrNotFound) {
		t.Fatalf("closing through another state = %v, want ErrNotFound", err)
	}

	in.CreatedBy.ID = u.ID + 999
	if _, err := NewPostgres(pool).CreateAction(ctx, in); err == nil {
		t.Error("an action by an unknown user should be rejected")
	}
}
