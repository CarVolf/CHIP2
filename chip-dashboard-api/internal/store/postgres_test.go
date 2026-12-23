package store

import (
	"context"
	"reflect"
	"testing"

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

	in.CreatedBy.ID = u.ID + 999
	if _, err := NewPostgres(pool).CreateAction(ctx, in); err == nil {
		t.Error("an action by an unknown user should be rejected")
	}
}
