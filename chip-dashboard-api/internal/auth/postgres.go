package auth

import (
	"context"
	"embed"
	"errors"
	"fmt"
	"io/fs"
	"sort"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

//go:embed migrations/*.sql
var migrationsFS embed.FS

// Postgres implements Store.
type Postgres struct{ pool *pgxpool.Pool }

// OpenPostgres connects and applies any pending migrations.
func OpenPostgres(ctx context.Context, url string) (*Postgres, error) {
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		return nil, fmt.Errorf("parse DATABASE_URL: %w", err)
	}
	// Serverless instances are small and short-lived; keep the pool modest.
	cfg.MaxConns = 5
	cfg.MaxConnIdleTime = 2 * time.Minute
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, err
	}
	pingCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	if err := pool.Ping(pingCtx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("connect to database: %w", err)
	}
	p := &Postgres{pool: pool}
	if err := p.migrate(ctx); err != nil {
		pool.Close()
		return nil, err
	}
	return p, nil
}

func (p *Postgres) Close() { p.pool.Close() }

func (p *Postgres) Ping(ctx context.Context) error { return p.pool.Ping(ctx) }

// migrate applies migrations/*.sql in name order, once each, inside a
// transaction guarded by an advisory lock (several instances may start at once).
func (p *Postgres) migrate(ctx context.Context) error {
	names, err := fs.Glob(migrationsFS, "migrations/*.sql")
	if err != nil {
		return err
	}
	sort.Strings(names)
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(727274)`); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`); err != nil {
		return err
	}
	for _, name := range names {
		var done bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM schema_migrations WHERE name = $1)`, name).Scan(&done); err != nil {
			return err
		}
		if done {
			continue
		}
		sql, err := migrationsFS.ReadFile(name)
		if err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, string(sql)); err != nil {
			return fmt.Errorf("migration %s: %w", name, err)
		}
		if _, err := tx.Exec(ctx, `INSERT INTO schema_migrations (name) VALUES ($1)`, name); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

const userCols = `id, email, password_hash, name, mobile, role, state_key, district, employee_id, status,
	last_login_at, created_at`

func scanUser(row pgx.Row) (*User, error) {
	var u User
	var status string
	err := row.Scan(&u.ID, &u.Email, &u.passwordHash, &u.Name, &u.Mobile, &u.Role, &u.State, &u.District, &u.EmployeeID, &status,
		&u.LastLoginAt, &u.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	u.Status = Status(status)
	return &u, nil
}

func (p *Postgres) CreateUser(ctx context.Context, n NewUser) (*User, error) {
	row := p.pool.QueryRow(ctx, `INSERT INTO users (email, password_hash, name, mobile, role, state_key, district, employee_id, status)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING `+userCols,
		strings.TrimSpace(n.Email), n.PasswordHash, n.Name, n.Mobile, n.Role, n.State, n.District, n.EmployeeID, string(n.Status))
	u, err := scanUser(row)
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23505" {
		return nil, ErrEmailTaken
	}
	return u, err
}

func (p *Postgres) UserByEmail(ctx context.Context, email string) (*User, error) {
	return scanUser(p.pool.QueryRow(ctx, `SELECT `+userCols+` FROM users WHERE lower(email) = lower($1)`, strings.TrimSpace(email)))
}

func (p *Postgres) UserByID(ctx context.Context, id int64) (*User, error) {
	return scanUser(p.pool.QueryRow(ctx, `SELECT `+userCols+` FROM users WHERE id = $1`, id))
}

func (p *Postgres) ListUsers(ctx context.Context, state string, status Status) ([]User, error) {
	rows, err := p.pool.Query(ctx, `SELECT `+userCols+` FROM users
		WHERE state_key = $1 AND ($2 = '' OR status = $2) ORDER BY created_at DESC LIMIT 500`, state, string(status))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []User{}
	for rows.Next() {
		u, err := scanUser(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *u)
	}
	return out, rows.Err()
}

func (p *Postgres) ReviewUser(ctx context.Context, id int64, status Status, role string, reviewer int64) (*User, error) {
	return scanUser(p.pool.QueryRow(ctx, `WITH unlocked AS (DELETE FROM login_failures WHERE user_id = $1)
		UPDATE users SET status = $2, role = COALESCE(NULLIF($3, ''), role),
		reviewed_by = $4, reviewed_at = now(), updated_at = now()
		WHERE id = $1 RETURNING `+userCols, id, string(status), role, reviewer))
}

func (p *Postgres) LoginFailures(ctx context.Context, id int64, network string, since time.Time) (fromNetwork, total int, err error) {
	err = p.pool.QueryRow(ctx, `SELECT COALESCE(SUM(failures) FILTER (WHERE network = $2), 0), COALESCE(SUM(failures), 0)
		FROM login_failures WHERE user_id = $1 AND last_failed_at > $3`, id, network, since).Scan(&fromNetwork, &total)
	return fromNetwork, total, err
}

func (p *Postgres) RecordLoginFailure(ctx context.Context, id int64, network string, maxPerNetwork int, now, since time.Time) error {
	// One statement, so concurrent failures are all counted.
	_, err := p.pool.Exec(ctx, `INSERT INTO login_failures AS f (user_id, network, failures, last_failed_at)
		VALUES ($1, $2, 1, $4)
		ON CONFLICT (user_id, network) DO UPDATE SET
			failures = CASE WHEN f.last_failed_at <= $5 THEN 1 ELSE LEAST(f.failures + 1, $3) END,
			last_failed_at = $4`, id, network, maxPerNetwork, now, since)
	if err == nil {
		// Opportunistic clean-up: old rows no longer count towards anything.
		_, _ = p.pool.Exec(ctx, `DELETE FROM login_failures WHERE last_failed_at < now() - interval '1 day'`)
	}
	return err
}

func (p *Postgres) RecordLoginSuccess(ctx context.Context, id int64, network string, at time.Time) error {
	_, err := p.pool.Exec(ctx, `WITH cleared AS (DELETE FROM login_failures WHERE user_id = $1 AND network = $2)
		UPDATE users SET last_login_at = $3, updated_at = now() WHERE id = $1`, id, network, at)
	return err
}

func (p *Postgres) CreateSession(ctx context.Context, s Session) error {
	_, err := p.pool.Exec(ctx, `INSERT INTO sessions (token_hash, user_id, created_at, last_seen_at, expires_at, user_agent, ip)
		VALUES ($1, $2, $3, $3, $4, $5, $6)`, s.TokenHash, s.UserID, s.CreatedAt, s.ExpiresAt, s.UserAgent, s.IP)
	if err == nil {
		// Opportunistic clean-up so expired rows don't pile up.
		_, _ = p.pool.Exec(ctx, `DELETE FROM sessions WHERE expires_at < now() - interval '1 day'`)
	}
	return err
}

func (p *Postgres) SessionUser(ctx context.Context, tokenHash []byte, now time.Time, idle time.Duration) (*User, error) {
	// One round trip: refresh last_seen (only if within the idle window and
	// absolute expiry) and return the user.
	row := p.pool.QueryRow(ctx, `WITH s AS (
			UPDATE sessions SET last_seen_at = $2
			WHERE token_hash = $1 AND expires_at > $2 AND last_seen_at > $2 - $3::interval
			RETURNING user_id)
		SELECT `+prefixCols("u.")+` FROM users u JOIN s ON s.user_id = u.id`,
		tokenHash, now, fmt.Sprintf("%d seconds", int(idle.Seconds())))
	return scanUser(row)
}

func prefixCols(prefix string) string {
	cols := strings.Split(userCols, ",")
	for i, c := range cols {
		cols[i] = prefix + strings.TrimSpace(c)
	}
	return strings.Join(cols, ", ")
}

func (p *Postgres) DeleteSession(ctx context.Context, tokenHash []byte) error {
	_, err := p.pool.Exec(ctx, `DELETE FROM sessions WHERE token_hash = $1`, tokenHash)
	return err
}

func (p *Postgres) DeleteUserSessions(ctx context.Context, userID int64) error {
	_, err := p.pool.Exec(ctx, `DELETE FROM sessions WHERE user_id = $1`, userID)
	return err
}
