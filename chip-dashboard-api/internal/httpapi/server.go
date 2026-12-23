// Package httpapi exposes the dashboard's JSON API (/api/v1/...).
package httpapi

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"runtime/debug"
	"slices"
	"time"

	"github.com/sufiyanKB/chip-2.0/chip-dashboard-api/internal/auth"
	"github.com/sufiyanKB/chip-2.0/chip-dashboard-api/internal/fixtures"
	"github.com/sufiyanKB/chip-2.0/chip-dashboard-api/internal/store"
)

type Config struct {
	// AllowedOrigins are the browser origins allowed to call the API (CORS).
	AllowedOrigins []string
	// CookieSecure: "auto" (Secure cookie when the request arrived over
	// https, incl. X-Forwarded-Proto), "always" or "never".
	CookieSecure string
}

type Server struct {
	data          *fixtures.Data
	geo           map[string]fixtures.GeoTree
	store         store.Store
	auth          *auth.Service
	log           *slog.Logger
	cfg           Config
	router        *http.ServeMux
	loginLimit    *limiter
	registerLimit *limiter
}

func New(data *fixtures.Data, st store.Store, users auth.Store, log *slog.Logger, cfg Config) *Server {
	s := &Server{
		data: data, store: st, log: log, cfg: cfg, geo: map[string]fixtures.GeoTree{}, router: http.NewServeMux(),
		loginLimit:    newLimiter(20, 15*time.Minute),
		registerLimit: newLimiter(10, time.Hour),
	}
	for _, k := range data.StateList {
		s.geo[k] = fixtures.BuildGeo(data.States[k])
	}
	s.auth = &auth.Service{Store: users, Dir: directory{s}}
	s.routes()
	return s
}

// directory answers registration's "does this state/district exist?".
type directory struct{ s *Server }

func (d directory) HasState(state string) bool {
	_, ok := d.s.geo[state]
	return ok
}

func (d directory) HasDistrict(state, district string) bool {
	return slices.ContainsFunc(d.s.geo[state].AllDistricts(), func(x fixtures.District) bool { return x.Name == district })
}

func (s *Server) routes() {
	r := s.router
	r.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})

	// Public: sign-in and registration.
	r.HandleFunc("GET /api/v1/auth/options", s.handleAuthOptions)
	r.HandleFunc("POST /api/v1/auth/register", s.handleRegister)
	r.HandleFunc("POST /api/v1/auth/login", s.handleLogin)
	r.HandleFunc("POST /api/v1/auth/logout", s.handleLogout)

	// Everything else needs a signed-in, active user (and their own state).
	u := s.requireUser
	r.HandleFunc("GET /api/v1/auth/me", u(s.handleMe))
	r.HandleFunc("GET /api/v1/admin/users", u(s.handleAdminUsers))
	r.HandleFunc("POST /api/v1/admin/users/{id}/review", u(s.handleReviewUser))

	r.HandleFunc("GET /api/v1/meta", u(s.handleMeta))
	r.HandleFunc("GET /api/v1/notifications", u(s.handleNotifications))
	r.HandleFunc("GET /api/v1/action-options", u(s.handleActionOptions))

	r.HandleFunc("GET /api/v1/states/{state}/overview", u(s.withState(s.handleOverview)))
	r.HandleFunc("GET /api/v1/states/{state}/geo", u(s.withState(s.handleGeo)))
	r.HandleFunc("GET /api/v1/states/{state}/boundaries", u(s.withState(s.handleBoundaries)))
	r.HandleFunc("GET /api/v1/states/{state}/actions", u(s.withState(s.handleListActions)))
	r.HandleFunc("POST /api/v1/states/{state}/actions", u(s.withState(s.handleCreateAction)))
	r.HandleFunc("POST /api/v1/states/{state}/actions/{id}/status", u(s.withState(s.handleActionStatus)))

	r.HandleFunc("GET /api/v1/states/{state}/programs/{program}", u(s.withProgram(s.handleProgram)))
	r.HandleFunc("GET /api/v1/states/{state}/programs/{program}/indicators/{index}", u(s.withProgram(s.handleIndicator)))
	r.HandleFunc("GET /api/v1/states/{state}/programs/{program}/cascades/{index}", u(s.withProgram(s.handleCascade)))
	r.HandleFunc("GET /api/v1/states/{state}/programs/{program}/trend", u(s.withProgram(s.handleTrend)))

	r.HandleFunc("/", func(w http.ResponseWriter, _ *http.Request) {
		writeError(w, http.StatusNotFound, "not_found", "no such endpoint")
	})
}

// Handler returns the router wrapped in the standard middleware chain.
func (s *Server) Handler() http.Handler {
	return s.recoverer(s.logger(s.cors(securityHeaders(csrf(s.router)))))
}

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (r *statusRecorder) WriteHeader(code int) { r.status = code; r.ResponseWriter.WriteHeader(code) }

func (s *Server) logger(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(rec, r)
		s.log.Info("request", "method", r.Method, "path", r.URL.Path, "status", rec.status, "duration_ms", time.Since(start).Milliseconds())
	})
}

func (s *Server) recoverer(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if v := recover(); v != nil {
				if v == http.ErrAbortHandler {
					panic(v)
				}
				s.log.Error("panic", "path", r.URL.Path, "err", v, "stack", string(debug.Stack()))
				writeError(w, http.StatusInternalServerError, "internal", "internal server error")
			}
		}()
		next.ServeHTTP(w, r)
	})
}

func (s *Server) cors(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin != "" && slices.Contains(s.cfg.AllowedOrigins, origin) {
			h := w.Header()
			h.Set("Access-Control-Allow-Origin", origin)
			h.Add("Vary", "Origin")
			h.Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
			h.Set("Access-Control-Allow-Headers", "Content-Type, "+csrfHeader)
			h.Set("Access-Control-Allow-Credentials", "true")
			h.Set("Access-Control-Max-Age", "600")
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Cache-Control", "no-store")
		next.ServeHTTP(w, r)
	})
}

// ---------------------------------------------------------------------------
// Path parameter resolution
// ---------------------------------------------------------------------------

type stateCtx struct {
	key   string
	state fixtures.State
	geo   fixtures.GeoTree
}

type programCtx struct {
	stateCtx
	key     string
	program fixtures.Program
	card    fixtures.ProgramCard
}

func (s *Server) resolveState(w http.ResponseWriter, r *http.Request) (stateCtx, bool) {
	key := r.PathValue("state")
	st, ok := s.data.States[key]
	if !ok || !slices.Contains(s.data.StateList, key) {
		writeError(w, http.StatusNotFound, "unknown_state", "unknown state")
		return stateCtx{}, false
	}
	return stateCtx{key: key, state: st, geo: s.geo[key]}, true
}

func (s *Server) withState(h func(http.ResponseWriter, *http.Request, stateCtx)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if sc, ok := s.resolveState(w, r); ok {
			h(w, r, sc)
		}
	}
}

func (s *Server) withProgram(h func(http.ResponseWriter, *http.Request, programCtx)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		sc, ok := s.resolveState(w, r)
		if !ok {
			return
		}
		key := r.PathValue("program")
		idx := slices.IndexFunc(s.data.Programs, func(p fixtures.ProgramCard) bool { return p.Key == key })
		prog, found := s.data.Prog[key]
		if idx < 0 || !found {
			writeError(w, http.StatusNotFound, "unknown_program", "unknown program")
			return
		}
		h(w, r, programCtx{stateCtx: sc, key: key, program: prog, card: s.data.Programs[idx]})
	}
}

// ---------------------------------------------------------------------------
// JSON helpers
// ---------------------------------------------------------------------------

type apiError struct {
	Error struct {
		Code    string `json:"code"`
		Message string `json:"message"`
	} `json:"error"`
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, code, msg string) {
	var e apiError
	e.Error.Code, e.Error.Message = code, msg
	writeJSON(w, status, e)
}

const maxBodyBytes = 64 << 10

func decodeJSON(w http.ResponseWriter, r *http.Request, v any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, maxBodyBytes)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(v); err != nil {
		var tooBig *http.MaxBytesError
		if errors.As(err, &tooBig) {
			writeError(w, http.StatusRequestEntityTooLarge, "body_too_large", "request body too large")
		} else {
			writeError(w, http.StatusBadRequest, "invalid_json", "request body is not valid JSON for this endpoint")
		}
		return false
	}
	return true
}
