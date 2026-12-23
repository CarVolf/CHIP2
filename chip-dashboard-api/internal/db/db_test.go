package db_test

import (
	"context"
	"testing"

	"github.com/sufiyanKB/chip-2.0/chip-dashboard-api/internal/db"
	"github.com/sufiyanKB/chip-2.0/chip-dashboard-api/internal/db/dbtest"
)

func TestMigrateIsIdempotent(t *testing.T) {
	pool := dbtest.New(t)
	if err := db.Migrate(context.Background(), pool); err != nil {
		t.Fatalf("re-running migrations: %v", err)
	}
}
