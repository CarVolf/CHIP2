// Command api serves the CHIP 2.0 dashboard JSON API.
//
// Configuration (environment):
//
//	PORT             set by hosting platforms such as Vercel; when present the
//	                 API listens on :$PORT (all interfaces) and API_ADDR is ignored
//	API_ADDR         listen address (default 127.0.0.1:8090 — local only)
//	ALLOWED_ORIGINS  comma-separated browser origins for CORS (only needed
//	                 when the web app is served from a different origin)
//	                 (default http://localhost:5180,http://127.0.0.1:5180)
//	DATABASE_URL     Postgres connection string (required; user accounts,
//	                 sessions and actions). Locally read from .env.local if not set.
//	COOKIE_SECURE    auto (default) | always | never
package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/sufiyanKB/chip-2.0/chip-dashboard-api/internal/auth"
	"github.com/sufiyanKB/chip-2.0/chip-dashboard-api/internal/config"
	"github.com/sufiyanKB/chip-2.0/chip-dashboard-api/internal/db"
	"github.com/sufiyanKB/chip-2.0/chip-dashboard-api/internal/fixtures"
	"github.com/sufiyanKB/chip-2.0/chip-dashboard-api/internal/httpapi"
	"github.com/sufiyanKB/chip-2.0/chip-dashboard-api/internal/store"
)

func env(key, def string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return def
}

func main() {
	log := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	if err := run(log); err != nil {
		log.Error("api stopped", "err", err)
		os.Exit(1)
	}
}

func run(log *slog.Logger) error {
	if err := config.LoadDotEnv(".env.local"); err != nil {
		return err
	}
	data, err := fixtures.Load()
	if err != nil {
		return err
	}
	dbURL := env("DATABASE_URL", "")
	if dbURL == "" {
		return errors.New("DATABASE_URL is not set (see README: Database)")
	}
	pool, err := db.Open(context.Background(), dbURL)
	if err != nil {
		return err
	}
	defer pool.Close()
	var origins []string
	for _, o := range strings.Split(env("ALLOWED_ORIGINS", "http://localhost:5180,http://127.0.0.1:5180"), ",") {
		if o = strings.TrimSpace(o); o != "" {
			origins = append(origins, o)
		}
	}
	addr := env("API_ADDR", "127.0.0.1:8090")
	if port := env("PORT", ""); port != "" {
		addr = ":" + port
	}
	srv := &http.Server{
		Addr: addr,
		Handler: httpapi.New(data, store.NewPostgres(pool), auth.NewPostgres(pool), log, httpapi.Config{
			AllowedOrigins: origins, CookieSecure: env("COOKIE_SECURE", "auto"),
		}).Handler(),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	errc := make(chan error, 1)
	go func() {
		log.Info("api listening", "addr", srv.Addr, "origins", origins)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errc <- err
		}
		close(errc)
	}()
	select {
	case err := <-errc:
		return err
	case <-ctx.Done():
	}
	log.Info("shutting down")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	return srv.Shutdown(shutdownCtx)
}
