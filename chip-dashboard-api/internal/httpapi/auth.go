package httpapi

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/sufiyanKB/chip-2.0/chip-dashboard-api/internal/auth"
)

// ---------------------------------------------------------------------------
// Cookies
// ---------------------------------------------------------------------------

const (
	cookieSecure   = "__Host-chip_session" // https: browser enforces Secure, Path=/, no Domain
	cookieInsecure = "chip_session"        // plain-http local development only
	csrfHeader     = "X-CHIP-Request"
)

func (s *Server) isHTTPS(r *http.Request) bool {
	switch s.cfg.CookieSecure {
	case "always":
		return true
	case "never":
		return false
	}
	return r.TLS != nil || strings.EqualFold(r.Header.Get("X-Forwarded-Proto"), "https")
}

func (s *Server) setSessionCookie(w http.ResponseWriter, r *http.Request, token string, expires time.Time) {
	secure := s.isHTTPS(r)
	name := cookieInsecure
	if secure {
		name = cookieSecure
	}
	http.SetCookie(w, &http.Cookie{
		Name: name, Value: token, Path: "/", Expires: expires, MaxAge: int(time.Until(expires).Seconds()),
		HttpOnly: true, Secure: secure, SameSite: http.SameSiteLaxMode,
	})
}

func (s *Server) clearSessionCookie(w http.ResponseWriter, r *http.Request) {
	for _, name := range []string{cookieSecure, cookieInsecure} {
		secure := name == cookieSecure
		if secure && !s.isHTTPS(r) {
			continue
		}
		http.SetCookie(w, &http.Cookie{Name: name, Value: "", Path: "/", MaxAge: -1, HttpOnly: true, Secure: secure, SameSite: http.SameSiteLaxMode})
	}
}

func sessionToken(r *http.Request) string {
	for _, name := range []string{cookieSecure, cookieInsecure} {
		if c, err := r.Cookie(name); err == nil && c.Value != "" {
			return c.Value
		}
	}
	return ""
}

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------

type ctxKey int

const userKey ctxKey = 1

func currentUser(r *http.Request) *auth.User {
	u, _ := r.Context().Value(userKey).(*auth.User)
	return u
}

// csrf blocks cross-site form posts: every state-changing request must carry
// a custom header, which browsers only send cross-origin after a CORS
// preflight that our allow-list refuses.
func csrf(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.Method {
		case http.MethodGet, http.MethodHead, http.MethodOptions:
		default:
			if r.Header.Get(csrfHeader) != "1" {
				writeError(w, http.StatusForbidden, "csrf", "missing "+csrfHeader+" header")
				return
			}
		}
		next.ServeHTTP(w, r)
	})
}

// requireUser rejects requests without a live session; when the route has a
// {state}, the user must belong to that state.
func (s *Server) requireUser(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		u, err := s.auth.Authenticate(r.Context(), sessionToken(r))
		if err != nil {
			if !errors.Is(err, auth.ErrNotFound) {
				s.log.Error("authenticate", "err", err)
				writeError(w, http.StatusServiceUnavailable, "auth_unavailable", "sign-in service unavailable")
				return
			}
			writeError(w, http.StatusUnauthorized, "unauthenticated", "sign in to continue")
			return
		}
		if st := r.PathValue("state"); st != "" && st != u.State {
			writeError(w, http.StatusForbidden, "wrong_state", "your account only has access to your own state")
			return
		}
		next(w, r.WithContext(context.WithValue(r.Context(), userKey, u)))
	}
}

// ---------------------------------------------------------------------------
// Rate limiting (best effort: per instance, fixed window per client IP)
// ---------------------------------------------------------------------------

type limiter struct {
	mu     sync.Mutex
	limit  int
	window time.Duration
	hits   map[string]*bucket
}

type bucket struct {
	start time.Time
	n     int
}

func newLimiter(limit int, window time.Duration) *limiter {
	return &limiter{limit: limit, window: window, hits: map[string]*bucket{}}
}

func (l *limiter) allow(key string) (bool, time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := time.Now()
	if len(l.hits) > 50000 { // bound memory
		for k, b := range l.hits {
			if now.Sub(b.start) > l.window {
				delete(l.hits, k)
			}
		}
	}
	b, ok := l.hits[key]
	if !ok || now.Sub(b.start) > l.window {
		l.hits[key] = &bucket{start: now, n: 1}
		return true, 0
	}
	b.n++
	if b.n > l.limit {
		return false, l.window - now.Sub(b.start)
	}
	return true, 0
}

func clientIP(r *http.Request) string {
	for _, h := range []string{"X-Vercel-Forwarded-For", "X-Real-IP", "X-Forwarded-For"} {
		if v := r.Header.Get(h); v != "" {
			ip, _, _ := strings.Cut(v, ",")
			return strings.TrimSpace(ip)
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

func (s *Server) limited(l *limiter, w http.ResponseWriter, r *http.Request) bool {
	ok, wait := l.allow(clientIP(r))
	if !ok {
		w.Header().Set("Retry-After", strconv.Itoa(int(wait.Seconds())+1))
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many attempts, please wait and try again")
	}
	return !ok
}

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

type authOptionsState struct {
	Key       string   `json:"key"`
	Name      string   `json:"name"`
	Districts []string `json:"districts"`
}

// handleAuthOptions is public: what the registration form offers.
func (s *Server) handleAuthOptions(w http.ResponseWriter, _ *http.Request) {
	states := make([]authOptionsState, 0, len(s.data.StateList))
	for _, k := range s.data.StateList {
		st := authOptionsState{Key: k, Name: s.data.States[k].Name}
		for _, d := range s.geo[k].AllDistricts() {
			st.Districts = append(st.Districts, d.Name)
		}
		states = append(states, st)
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"roles": auth.Roles, "states": states,
		"passwordMinLength": auth.MinPasswordLen, "passwordMaxLength": auth.MaxPasswordLen,
	})
}

func (s *Server) handleRegister(w http.ResponseWriter, r *http.Request) {
	if s.limited(s.registerLimit, w, r) {
		return
	}
	var req auth.Registration
	if !decodeJSON(w, r, &req) {
		return
	}
	err := s.auth.Register(r.Context(), req)
	var verr auth.ValidationError
	switch {
	case errors.As(err, &verr):
		writeJSON(w, http.StatusUnprocessableEntity, map[string]any{
			"error":  map[string]string{"code": "validation_failed", "message": "some fields need attention"},
			"fields": verr,
		})
	case err != nil:
		s.log.Error("register", "err", err)
		writeError(w, http.StatusInternalServerError, "internal", "could not register, please try again")
	default:
		// Same response whether or not the email already existed.
		writeJSON(w, http.StatusAccepted, map[string]string{
			"status":  "pending",
			"message": "Registration received. A State Admin will review it; you can sign in once it's approved.",
		})
	}
}

var invalidLoginMessage = fmt.Sprintf("Incorrect email or password. After %d wrong attempts, sign-in is paused for %d minutes.",
	auth.MaxFailedLogins, int(auth.LockoutDuration.Minutes()))

type loginReq struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	if s.limited(s.loginLimit, w, r) {
		return
	}
	var req loginReq
	if !decodeJSON(w, r, &req) {
		return
	}
	res, err := s.auth.Login(r.Context(), req.Email, req.Password, r.UserAgent(), clientIP(r))
	switch {
	case errors.Is(err, auth.ErrInvalidCredentials), errors.Is(err, auth.ErrLocked):
		// Same answer for a wrong password, an unknown email and a locked
		// account, so none of them reveals whether the account exists.
		if errors.Is(err, auth.ErrLocked) {
			s.log.Warn("login refused: account locked", "ip", clientIP(r))
		}
		writeError(w, http.StatusUnauthorized, "invalid_credentials", invalidLoginMessage)
	case errors.Is(err, auth.ErrPending):
		writeError(w, http.StatusForbidden, "pending_approval", "Your registration is waiting for approval by a State Admin.")
	case errors.Is(err, auth.ErrRejected):
		writeError(w, http.StatusForbidden, "rejected", "Your registration was not approved. Contact your State Admin.")
	case errors.Is(err, auth.ErrInactive):
		writeError(w, http.StatusForbidden, "inactive", "Your account is inactive. Contact your State Admin.")
	case err != nil:
		s.log.Error("login", "err", err)
		writeError(w, http.StatusInternalServerError, "internal", "could not sign in, please try again")
	default:
		s.setSessionCookie(w, r, res.Token, res.ExpiresAt)
		s.log.Info("login", "user_id", res.User.ID)
		writeJSON(w, http.StatusOK, map[string]any{"user": res.User})
	}
}

func (s *Server) handleLogout(w http.ResponseWriter, r *http.Request) {
	if err := s.auth.Logout(r.Context(), sessionToken(r)); err != nil {
		s.log.Error("logout", "err", err)
	}
	s.clearSessionCookie(w, r)
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleMe(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{"user": currentUser(r)})
}

func (s *Server) handleAdminUsers(w http.ResponseWriter, r *http.Request) {
	admin := currentUser(r)
	if !admin.IsAdmin() {
		writeError(w, http.StatusForbidden, "forbidden", "only State Admins can manage users")
		return
	}
	status := auth.Status(r.URL.Query().Get("status"))
	switch status {
	case "", auth.StatusPending, auth.StatusActive, auth.StatusInactive, auth.StatusRejected:
	default:
		writeError(w, http.StatusBadRequest, "invalid_status", "status must be pending, active, inactive or rejected")
		return
	}
	users, err := s.auth.Store.ListUsers(r.Context(), admin.State, status)
	if err != nil {
		s.log.Error("list users", "err", err)
		writeError(w, http.StatusInternalServerError, "internal", "could not load users")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"users": users})
}

type reviewReq struct {
	Status auth.Status `json:"status"`
	Role   string      `json:"role"`
}

func (s *Server) handleReviewUser(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeError(w, http.StatusNotFound, "not_found", "no such user")
		return
	}
	var req reviewReq
	if !decodeJSON(w, r, &req) {
		return
	}
	u, err := s.auth.Review(r.Context(), currentUser(r), id, req.Status, req.Role)
	var verr auth.ValidationError
	switch {
	case errors.Is(err, auth.ErrForbidden):
		writeError(w, http.StatusForbidden, "forbidden", "only State Admins can manage users")
	case errors.Is(err, auth.ErrNotFound):
		writeError(w, http.StatusNotFound, "not_found", "no such user")
	case errors.As(err, &verr):
		writeJSON(w, http.StatusUnprocessableEntity, map[string]any{"error": map[string]string{"code": "validation_failed", "message": "invalid review"}, "fields": verr})
	case err != nil:
		s.log.Error("review user", "err", err)
		writeError(w, http.StatusInternalServerError, "internal", "could not update the user")
	default:
		s.log.Info("user reviewed", "admin_id", currentUser(r).ID, "user_id", u.ID, "status", u.Status)
		writeJSON(w, http.StatusOK, map[string]any{"user": u})
	}
}
