package store

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Postgres implements Store. The schema is in internal/db/migrations.
type Postgres struct{ pool *pgxpool.Pool }

func NewPostgres(pool *pgxpool.Pool) *Postgres { return &Postgres{pool: pool} }

func (p *Postgres) CreateAction(ctx context.Context, a Action) (Action, error) {
	a = prepare(a, time.Now())
	_, err := p.pool.Exec(ctx, `INSERT INTO actions (id, state_key, program, indicator, geography_name, geography_level, geography_value,
			initiated_on, expected_by, target, responsible, types, other_text, status, created_by, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8::text::date, $9::text::date, $10, $11, $12, $13, $14, $15, $16)`,
		a.ID, a.State, a.Program, a.Indicator, a.Geography.Name, a.Geography.Level, a.Geography.Value,
		a.InitiatedOn, a.ExpectedBy, a.Target, a.Responsible, a.Types, a.OtherText, a.Status, a.CreatedBy.ID, a.CreatedAt)
	if err != nil {
		return Action{}, err
	}
	return a, nil
}

func (p *Postgres) ListActions(ctx context.Context, state string) ([]Action, error) {
	rows, err := p.pool.Query(ctx, `SELECT a.id, a.state_key, a.program, a.indicator, a.geography_name, a.geography_level, a.geography_value,
			to_char(a.initiated_on, 'YYYY-MM-DD'), to_char(a.expected_by, 'YYYY-MM-DD'), a.target, a.responsible, a.types, a.other_text,
			a.status, u.id, u.name, a.created_at
		FROM actions a JOIN users u ON u.id = a.created_by
		WHERE a.state_key = $1 ORDER BY a.created_at DESC, a.id LIMIT $2`, state, MaxListed)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Action{}
	for rows.Next() {
		var a Action
		if err := rows.Scan(&a.ID, &a.State, &a.Program, &a.Indicator, &a.Geography.Name, &a.Geography.Level, &a.Geography.Value,
			&a.InitiatedOn, &a.ExpectedBy, &a.Target, &a.Responsible, &a.Types, &a.OtherText,
			&a.Status, &a.CreatedBy.ID, &a.CreatedBy.Name, &a.CreatedAt); err != nil {
			return nil, err
		}
		a.CreatedAt = a.CreatedAt.UTC()
		out = append(out, a)
	}
	return out, rows.Err()
}
