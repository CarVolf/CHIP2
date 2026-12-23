package httpapi

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/sufiyanKB/chip-2.0/chip-dashboard-api/internal/auth"
)

const goodReg = `{"name":"Asha Verma","email":"asha@rj.gov.in","password":"correct horse battery","mobile":"+91 98765 43210",
"role":"District Health Officer","state":"rajasthan","district":"Jaipur","employeeId":"RJ-1042"}`

func TestDataRequiresSignIn(t *testing.T) {
	ts := newEnv(t)
	for _, p := range []string{"/api/v1/meta", "/api/v1/states/rajasthan/overview", "/api/v1/auth/me", "/api/v1/admin/users"} {
		if rec, _ := doAs(t, ts, "", http.MethodGet, p, ""); rec.Code != http.StatusUnauthorized {
			t.Errorf("GET %s without session = %d, want 401", p, rec.Code)
		}
	}
	if rec, _ := doAs(t, ts, "bogus-token", http.MethodGet, "/api/v1/meta", ""); rec.Code != http.StatusUnauthorized {
		t.Errorf("bogus token = %d, want 401", rec.Code)
	}
	if rec, _ := doAs(t, ts, "", http.MethodGet, "/api/v1/auth/options", ""); rec.Code != http.StatusOK {
		t.Errorf("auth options should be public, got %d", rec.Code)
	}
}

func TestCSRFHeaderRequired(t *testing.T) {
	ts := newEnv(t)
	req, _ := http.NewRequest(http.MethodPost, "/api/v1/auth/login", strings.NewReader(`{"email":"a@b.in","password":"x"}`))
	rec := &recorder{header: http.Header{}}
	ts.ServeHTTP(rec, req)
	if rec.code != http.StatusForbidden {
		t.Errorf("POST without %s = %d, want 403", csrfHeader, rec.code)
	}
}

func TestRegisterApproveLoginFlow(t *testing.T) {
	ts := newEnv(t)

	// Validation errors come back per field.
	rec, body := doAs(t, ts, "", http.MethodPost, "/api/v1/auth/register", `{"name":"","email":"nope","password":"short","mobile":"123","role":"King","state":"mars","employeeId":"!"}`)
	if rec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("bad registration = %d", rec.Code)
	}
	fields := body["fields"].(map[string]any)
	for _, f := range []string{"name", "email", "password", "mobile", "role", "state", "employeeId"} {
		if _, ok := fields[f]; !ok {
			t.Errorf("expected a %q error, got %v", f, fields)
		}
	}

	// Valid registration → pending; a duplicate looks identical (no enumeration).
	for i := 0; i < 2; i++ {
		if rec, body := doAs(t, ts, "", http.MethodPost, "/api/v1/auth/register", goodReg); rec.Code != http.StatusAccepted || body["status"] != "pending" {
			t.Fatalf("register #%d = %d %v", i, rec.Code, body)
		}
	}
	u, err := ts.users.UserByEmail(t.Context(), "ASHA@rj.gov.in")
	if err != nil || u.Status != auth.StatusPending || u.Mobile != "9876543210" {
		t.Fatalf("stored user = %+v, %v", u, err)
	}

	// Pending users can't sign in (but only learn that with the right password).
	login := `{"email":"asha@rj.gov.in","password":"correct horse battery"}`
	if rec, body := doAs(t, ts, "", http.MethodPost, "/api/v1/auth/login", login); rec.Code != http.StatusForbidden || code(body) != "pending_approval" {
		t.Fatalf("pending login = %d %v", rec.Code, body)
	}
	if rec, body := doAs(t, ts, "", http.MethodPost, "/api/v1/auth/login", `{"email":"asha@rj.gov.in","password":"wrong password!!"}`); rec.Code != http.StatusUnauthorized || code(body) != "invalid_credentials" {
		t.Fatalf("wrong password on pending = %d %v", rec.Code, body)
	}

	// The State Admin sees and approves it.
	_, list := do(t, ts, http.MethodGet, "/api/v1/admin/users?status=pending", "")
	if n := len(list["users"].([]any)); n != 1 {
		t.Fatalf("pending users = %d", n)
	}
	path := "/api/v1/admin/users/" + itoa(u.ID) + "/review"
	if rec, body := do(t, ts, http.MethodPost, path, `{"status":"active","role":"Program Officer"}`); rec.Code != http.StatusOK || body["user"].(map[string]any)["role"] != "Program Officer" {
		t.Fatalf("approve = %d %v", rec.Code, body)
	}

	// Now login works, sets an HttpOnly cookie, and the session opens the dashboard.
	rec, body = doAs(t, ts, "", http.MethodPost, "/api/v1/auth/login", login)
	if rec.Code != http.StatusOK {
		t.Fatalf("login = %d %v", rec.Code, body)
	}
	cookie := rec.Result().Cookies()[0]
	if !cookie.HttpOnly || cookie.SameSite != http.SameSiteLaxMode || cookie.Value == "" {
		t.Errorf("cookie flags = %+v", cookie)
	}
	if rec, me := doAs(t, ts, cookie.Value, http.MethodGet, "/api/v1/auth/me", ""); rec.Code != http.StatusOK || me["user"].(map[string]any)["email"] != "asha@rj.gov.in" {
		t.Fatalf("me = %d %v", rec.Code, me)
	}
	if rec, _ := doAs(t, ts, cookie.Value, http.MethodGet, "/api/v1/states/rajasthan/overview", ""); rec.Code != http.StatusOK {
		t.Errorf("overview with session = %d", rec.Code)
	}
	// Not an admin: can't manage users.
	if rec, _ := doAs(t, ts, cookie.Value, http.MethodGet, "/api/v1/admin/users", ""); rec.Code != http.StatusForbidden {
		t.Errorf("non-admin list users = %d, want 403", rec.Code)
	}

	// Logout ends the session.
	if rec, _ := doAs(t, ts, cookie.Value, http.MethodPost, "/api/v1/auth/logout", ""); rec.Code != http.StatusNoContent {
		t.Errorf("logout = %d", rec.Code)
	}
	if rec, _ := doAs(t, ts, cookie.Value, http.MethodGet, "/api/v1/auth/me", ""); rec.Code != http.StatusUnauthorized {
		t.Errorf("me after logout = %d, want 401", rec.Code)
	}

	// Deactivating a user kills their sessions immediately.
	_, body = doAs(t, ts, "", http.MethodPost, "/api/v1/auth/login", login)
	rec2, _ := doAs(t, ts, "", http.MethodPost, "/api/v1/auth/login", login)
	tok := rec2.Result().Cookies()[0].Value
	do(t, ts, http.MethodPost, path, `{"status":"inactive"}`)
	if rec, _ := doAs(t, ts, tok, http.MethodGet, "/api/v1/auth/me", ""); rec.Code != http.StatusUnauthorized {
		t.Errorf("session after deactivation = %d, want 401", rec.Code)
	}
	_ = body
}

func TestLoginLockout(t *testing.T) {
	ts := newEnv(t)
	doAs(t, ts, "", http.MethodPost, "/api/v1/auth/register", goodReg)
	u, _ := ts.users.UserByEmail(t.Context(), "asha@rj.gov.in")
	ts.users.ReviewUser(t.Context(), u.ID, auth.StatusActive, "", 1)

	bad := `{"email":"asha@rj.gov.in","password":"definitely wrong"}`
	for i := 0; i < auth.MaxFailedLogins; i++ {
		if rec, _ := doAs(t, ts, "", http.MethodPost, "/api/v1/auth/login", bad); rec.Code != http.StatusUnauthorized {
			t.Fatalf("attempt %d = %d", i, rec.Code)
		}
	}
	// Locked now: even the right password is refused, and the answer is
	// identical to the one for an unknown email (no enumeration).
	locked, _ := doAs(t, ts, "", http.MethodPost, "/api/v1/auth/login", `{"email":"asha@rj.gov.in","password":"correct horse battery"}`)
	unknown, body := doAs(t, ts, "", http.MethodPost, "/api/v1/auth/login", `{"email":"ghost@rj.gov.in","password":"whatever12345"}`)
	if unknown.Code != http.StatusUnauthorized || code(body) != "invalid_credentials" {
		t.Fatalf("unknown email = %d %v", unknown.Code, body)
	}
	if locked.Code != unknown.Code || locked.Body.String() != unknown.Body.String() {
		t.Fatalf("locked = %d %s, unknown = %d %s; must be identical", locked.Code, locked.Body, unknown.Code, unknown.Body)
	}

	// The owner can still sign in from another address.
	req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", strings.NewReader(`{"email":"asha@rj.gov.in","password":"correct horse battery"}`))
	req.Header.Set(csrfHeader, "1")
	req.Header.Set("X-Vercel-Forwarded-For", "198.51.100.7")
	rec := httptest.NewRecorder()
	ts.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("login from another address = %d %s", rec.Code, rec.Body)
	}
}

func TestAdminScopedToOwnState(t *testing.T) {
	ts := newEnv(t)
	other := ts.sessionFor(t, "admin@ka.gov.in", auth.AdminRole, "karnataka", auth.StatusActive)
	reg := strings.Replace(goodReg, `"state":"rajasthan","district":"Jaipur"`, `"state":"karnataka","district":"Mysuru"`, 1)
	if rec, _ := doAs(t, ts, "", http.MethodPost, "/api/v1/auth/register", reg); rec.Code != http.StatusAccepted {
		t.Fatalf("register = %d", rec.Code)
	}
	u, _ := ts.users.UserByEmail(t.Context(), "asha@rj.gov.in")
	// The Rajasthan admin can neither list nor approve a Karnataka user.
	_, list := do(t, ts, http.MethodGet, "/api/v1/admin/users?status=pending", "")
	if n := len(list["users"].([]any)); n != 0 {
		t.Errorf("rajasthan admin sees %d karnataka users", n)
	}
	if rec, _ := do(t, ts, http.MethodPost, "/api/v1/admin/users/"+itoa(u.ID)+"/review", `{"status":"active"}`); rec.Code != http.StatusNotFound {
		t.Errorf("cross-state approve = %d, want 404", rec.Code)
	}
	if rec, _ := doAs(t, ts, other, http.MethodPost, "/api/v1/admin/users/"+itoa(u.ID)+"/review", `{"status":"active"}`); rec.Code != http.StatusOK {
		t.Errorf("own-state approve = %d", rec.Code)
	}
}

func code(body map[string]any) string {
	e, _ := body["error"].(map[string]any)
	s, _ := e["code"].(string)
	return s
}

func itoa(n int64) string {
	b := []byte{}
	if n == 0 {
		return "0"
	}
	for n > 0 {
		b = append([]byte{byte('0' + n%10)}, b...)
		n /= 10
	}
	return string(b)
}

// recorder is a minimal ResponseWriter for requests built without httptest
// helpers (so no default headers are added).
type recorder struct {
	header http.Header
	code   int
}

func (r *recorder) Header() http.Header         { return r.header }
func (r *recorder) Write(b []byte) (int, error) { return len(b), nil }
func (r *recorder) WriteHeader(c int)           { r.code = c }
