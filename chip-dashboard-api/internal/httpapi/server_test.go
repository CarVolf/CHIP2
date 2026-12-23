package httpapi

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"
	"time"

	"github.com/sufiyanKB/chip-2.0/chip-dashboard-api/internal/auth"
	"github.com/sufiyanKB/chip-2.0/chip-dashboard-api/internal/fixtures"
	"github.com/sufiyanKB/chip-2.0/chip-dashboard-api/internal/store"
)

// testServer wraps the API with an in-memory user store. Requests made with
// do() carry the session of an active Rajasthan State Admin unless the
// session is cleared, plus the CSRF header.
type testServer struct {
	http.Handler
	users *auth.Memory
	token string
}

func newEnv(t *testing.T) *testServer {
	t.Helper()
	d, err := fixtures.Load()
	if err != nil {
		t.Fatal(err)
	}
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	users := auth.NewMemory()
	h := New(d, store.NewMemory(), users, log, Config{AllowedOrigins: []string{"http://localhost:5180"}}).Handler()
	ts := &testServer{Handler: h, users: users}
	ts.token = ts.sessionFor(t, "admin@rj.gov.in", auth.AdminRole, "rajasthan", auth.StatusActive)
	return ts
}

// sessionFor creates a user and a live session for it, returning the token.
func (ts *testServer) sessionFor(t *testing.T, email, role, state string, status auth.Status) string {
	t.Helper()
	ctx := context.Background()
	u, err := ts.users.CreateUser(ctx, auth.NewUser{Email: email, Name: "Test " + role, Mobile: "9876543210", Role: role, State: state, EmployeeID: "EMP1", Status: status})
	if err != nil {
		t.Fatal(err)
	}
	token, hash, _ := auth.NewSessionToken()
	if err := ts.users.CreateSession(ctx, auth.Session{TokenHash: hash, UserID: u.ID, CreatedAt: time.Now(), ExpiresAt: time.Now().Add(time.Hour)}); err != nil {
		t.Fatal(err)
	}
	return token
}

func newTestServer(t *testing.T) *testServer { return newEnv(t) }

func do(t *testing.T, h http.Handler, method, path, body string) (*httptest.ResponseRecorder, map[string]any) {
	t.Helper()
	token := ""
	if ts, ok := h.(*testServer); ok {
		token = ts.token
	}
	return doAs(t, h, token, method, path, body)
}

func doAs(t *testing.T, h http.Handler, token, method, path, body string) (*httptest.ResponseRecorder, map[string]any) {
	t.Helper()
	var rd io.Reader
	if body != "" {
		rd = strings.NewReader(body)
	}
	req := httptest.NewRequest(method, path, rd)
	req.Header.Set("Origin", "http://localhost:5180")
	req.Header.Set(csrfHeader, "1")
	if token != "" {
		req.AddCookie(&http.Cookie{Name: cookieInsecure, Value: token})
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	var out map[string]any
	_ = json.Unmarshal(rec.Body.Bytes(), &out)
	return rec, out
}

func TestReadEndpoints(t *testing.T) {
	h := newTestServer(t)
	cases := []struct {
		path   string
		status int
	}{
		{"/healthz", 200},
		{"/api/v1/meta", 200},
		{"/api/v1/notifications", 200},
		{"/api/v1/action-options", 200},
		{"/api/v1/states/rajasthan/overview", 200},
		{"/api/v1/states/rajasthan/overview?metric=imm", 200},
		{"/api/v1/states/rajasthan/overview?metric=bogus", 400},
		{"/api/v1/states/nowhere/overview", 403},
		{"/api/v1/states/maharashtra/geo", 403}, // signed-in user belongs to Rajasthan
		{"/api/v1/states/rajasthan/boundaries", 200},
		{"/api/v1/states/karnataka/boundaries", 403},
		{"/api/v1/states/nowhere/boundaries", 403},
		{"/api/v1/states/rajasthan/programs/dhs", 200},
		{"/api/v1/states/rajasthan/programs/larvae", 200},
		{"/api/v1/states/rajasthan/programs/nope", 404},
		{"/api/v1/states/rajasthan/programs/dhs/indicators/0", 200},
		{"/api/v1/states/rajasthan/programs/dhs/indicators/4", 200},
		{"/api/v1/states/rajasthan/programs/dhs/indicators/999", 404},
		{"/api/v1/states/rajasthan/programs/dhs/indicators/-1", 404},
		{"/api/v1/states/rajasthan/programs/dhs/cascades/0?stage=1&period=0", 200},
		{"/api/v1/states/rajasthan/programs/dhs/cascades/0?stage=0", 400},
		{"/api/v1/states/rajasthan/programs/dhs/cascades/0?stage=9", 400},
		{"/api/v1/states/rajasthan/programs/dhs/cascades/0?period=x", 400},
		{"/api/v1/states/rajasthan/programs/dhs/trend", 200},
		{"/api/v1/states/rajasthan/programs/dhs/trend?range=12w", 200},
		{"/api/v1/states/rajasthan/programs/dhs/trend?range=12m", 200},
		{"/api/v1/states/rajasthan/programs/dhs/trend?range=custom&from=2026-07-05&to=2026-08-03", 200},
		{"/api/v1/states/rajasthan/programs/dhs/trend?range=custom&from=2026-08-05&to=2026-08-03", 400},
		{"/api/v1/states/rajasthan/programs/dhs/trend?range=custom&from=2026-08-01&to=2026-09-01", 400},
		{"/api/v1/states/rajasthan/programs/dhs/trend?range=custom&from=2020-01-01&to=2026-08-01", 400},
		{"/api/v1/states/rajasthan/programs/dhs/trend?range=5y", 400},
		{"/api/v1/states/rajasthan/programs/dhs/trend?division=Jaipur&district=Alwar", 200},
		{"/api/v1/states/rajasthan/programs/dhs/trend?division=Jaipur&district=Kota", 400},
		{"/api/v1/states/rajasthan/programs/dhs/trend?district=Alwar", 400},
		{"/api/v1/does-not-exist", 404},
	}
	for _, c := range cases {
		rec, _ := do(t, h, http.MethodGet, c.path, "")
		if rec.Code != c.status {
			t.Errorf("GET %s = %d, want %d (%s)", c.path, rec.Code, c.status, rec.Body.String())
		}
	}
}

func TestTrendShape(t *testing.T) {
	h := newTestServer(t)
	_, body := do(t, h, http.MethodGet, "/api/v1/states/rajasthan/programs/dhs/trend?range=12m", "")
	dates := body["dates"].([]any)
	if len(dates) != 12 || dates[0] != "2025-09-01" || dates[11] != "2026-08-01" {
		t.Errorf("12m dates = %v", dates)
	}
	series := body["series"].(map[string]any)
	if len(series["registered"].([]any)) != 12 {
		t.Errorf("series length wrong")
	}
	_, body = do(t, h, http.MethodGet, "/api/v1/states/rajasthan/programs/dhs/trend", "")
	d := body["dates"].([]any)
	if d[len(d)-1] != "2026-08-03" || d[0] != "2026-07-05" {
		t.Errorf("30d dates = %v .. %v", d[0], d[len(d)-1])
	}
}

func TestIndicatorTotals(t *testing.T) {
	h := newTestServer(t)
	_, body := do(t, h, http.MethodGet, "/api/v1/states/rajasthan/programs/dhs/indicators/0", "")
	rows := body["rows"].([]any)
	if len(rows) != 33 {
		t.Fatalf("rows = %d", len(rows))
	}
	first := rows[0].(map[string]any)
	if first["district"] != "Jaipur" || first["a"].(float64) != 40205 || first["b"].(float64) != 70645 {
		t.Errorf("first row = %v", first)
	}
	_, body = do(t, h, http.MethodGet, "/api/v1/states/rajasthan/programs/dhs/indicators/4", "")
	if body["isSexRatio"] != true || body["name"] != "Sex Ratio" {
		t.Errorf("indicator 4 = %v %v", body["name"], body["isSexRatio"])
	}
}

func TestCORS(t *testing.T) {
	h := newTestServer(t)
	rec, _ := do(t, h, http.MethodGet, "/api/v1/meta", "")
	if rec.Header().Get("Access-Control-Allow-Origin") != "http://localhost:5180" {
		t.Error("allowed origin not echoed")
	}
	req := httptest.NewRequest(http.MethodGet, "/api/v1/auth/options", nil)
	req.Header.Set("Origin", "https://evil.example")
	rec2 := httptest.NewRecorder()
	h.ServeHTTP(rec2, req)
	if rec2.Header().Get("Access-Control-Allow-Origin") != "" {
		t.Error("disallowed origin was echoed")
	}
}

const validAction = `{"program":"dhs","indicator":"Active ASHA vs assigned","geography":{"name":"Jaipur Division","level":"Division","value":"63%"},
"initiatedOn":"2026-08-03","expectedBy":"2026-12-31","target":"80%","responsible":"Taluk CHO — Hunsur","types":["Data quality improvement"]}`

func TestCreateAndListActions(t *testing.T) {
	h := newTestServer(t)
	action := strings.Replace(validAction, "Taluk CHO — Hunsur", " Dr Asha Verma, PHC Jaipur ", 1)
	rec, body := do(t, h, http.MethodPost, "/api/v1/states/rajasthan/actions", action)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create = %d %s", rec.Code, rec.Body.String())
	}
	if id, _ := body["id"].(string); !strings.HasPrefix(id, "act_") || body["status"] != "open" {
		t.Errorf("created = %v", body)
	}
	_, list := do(t, h, http.MethodGet, "/api/v1/states/rajasthan/actions", "")
	if got := body["responsible"]; got != "Dr Asha Verma, PHC Jaipur" {
		t.Errorf("responsible = %v, want the trimmed free text", got)
	}
	if n := len(list["actions"].([]any)); n != 1 {
		t.Errorf("rajasthan actions = %d", n)
	}
	if rec, _ := do(t, h, http.MethodGet, "/api/v1/states/karnataka/actions", ""); rec.Code != http.StatusForbidden {
		t.Errorf("other state's actions = %d, want 403", rec.Code)
	}
}

// Every state gets the same overview text, so it must not name places in one.
func TestSampleDataIsFlaggedAndNamesNoPlaces(t *testing.T) {
	h := newTestServer(t)
	if _, meta := do(t, h, http.MethodGet, "/api/v1/meta", ""); meta["sampleData"] != true {
		t.Errorf("meta.sampleData = %v, want true", meta["sampleData"])
	}
	_, o := do(t, h, http.MethodGet, "/api/v1/states/rajasthan/overview", "")
	for _, k := range []string{"hero", "insights", "attention", "activity"} {
		text, _ := json.Marshal(o[k])
		for _, state := range []string{"rajasthan", "karnataka", "maharashtra"} {
			d, _ := fixtures.Load()
			for _, dist := range fixtures.BuildGeo(d.States[state]).AllDistricts() {
				if strings.Contains(string(text), dist.Name) {
					t.Errorf("overview %s names %s (%s)", k, dist.Name, state)
				}
			}
		}
	}
}

func TestCloseAndReopenAction(t *testing.T) {
	h := newTestServer(t)
	raiser := h.sessionFor(t, "raiser@rj.gov.in", "Program Officer", "rajasthan", auth.StatusActive)
	colleague := h.sessionFor(t, "other@rj.gov.in", "Program Officer", "rajasthan", auth.StatusActive)
	otherState := h.sessionFor(t, "admin@ka.gov.in", auth.AdminRole, "karnataka", auth.StatusActive)
	_, created := doAs(t, h, raiser, http.MethodPost, "/api/v1/states/rajasthan/actions", validAction)
	path := "/api/v1/states/rajasthan/actions/" + created["id"].(string) + "/status"

	for _, c := range []struct {
		name, token, path, body string
		code                    int
		status                  string
	}{
		{"signed out", "", path, `{"status":"done"}`, http.StatusUnauthorized, ""},
		{"colleague", colleague, path, `{"status":"done"}`, http.StatusForbidden, ""},
		{"other state's admin", otherState, path, `{"status":"done"}`, http.StatusForbidden, ""},
		{"via own state", otherState, strings.Replace(path, "rajasthan", "karnataka", 1), `{"status":"done"}`, http.StatusNotFound, ""},
		{"bad status", raiser, path, `{"status":"gone"}`, http.StatusBadRequest, ""},
		{"unknown action", raiser, "/api/v1/states/rajasthan/actions/act_nope/status", `{"status":"done"}`, http.StatusNotFound, ""},
		{"raiser closes", raiser, path, `{"status":"done"}`, http.StatusOK, "done"},
		{"colleague can't reopen", colleague, path, `{"status":"open"}`, http.StatusForbidden, ""},
		{"admin reopens", h.token, path, `{"status":"open"}`, http.StatusOK, "open"},
		{"admin closes", h.token, path, `{"status":"done"}`, http.StatusOK, "done"},
	} {
		rec, body := doAs(t, h, c.token, http.MethodPost, c.path, c.body)
		if rec.Code != c.code || (c.status != "" && body["status"] != c.status) {
			t.Errorf("%s = %d %v, want %d %s", c.name, rec.Code, body, c.code, c.status)
		}
		if _, closed := body["closedBy"]; closed != (c.status == "done") {
			t.Errorf("%s: closedBy present = %v", c.name, closed)
		}
	}
}

func TestCreateActionValidation(t *testing.T) {
	h := newTestServer(t)
	bad := map[string]string{
		"responsible": strings.Replace(validAction, "Taluk CHO — Hunsur", "  ", 1),
		"types":       strings.Replace(validAction, `["Data quality improvement"]`, `[]`, 1),
		"otherText":   strings.Replace(validAction, `["Data quality improvement"]`, `["Other"]`, 1),
		"expectedBy":  strings.Replace(validAction, "2026-12-31", "2026-01-01", 1),
		"program":     strings.Replace(validAction, `"dhs"`, `"zzz"`, 1),
		"initiatedOn": regexp.MustCompile(`"initiatedOn":\s*"[^"]*"`).ReplaceAllString(validAction, `"initiatedOn":"0000-01-01"`),
		"indicator":   regexp.MustCompile(`"indicator":\s*"`).ReplaceAllString(validAction, `"indicator":"\u0000`),
	}
	for field, body := range bad {
		rec, out := do(t, h, http.MethodPost, "/api/v1/states/rajasthan/actions", body)
		if rec.Code != http.StatusUnprocessableEntity {
			t.Errorf("%s: status %d", field, rec.Code)
			continue
		}
		if _, ok := out["fields"].(map[string]any)[field]; !ok {
			t.Errorf("%s: missing field error in %v", field, out["fields"])
		}
	}
	rec, _ := do(t, h, http.MethodPost, "/api/v1/states/rajasthan/actions", `{"program":"dhs","extra":1}`)
	if rec.Code != http.StatusBadRequest {
		t.Errorf("unknown field: status %d", rec.Code)
	}
	big := `{"indicator":"` + strings.Repeat("a", 70000) + `"}`
	rec, _ = do(t, h, http.MethodPost, "/api/v1/states/rajasthan/actions", big)
	if rec.Code != http.StatusRequestEntityTooLarge {
		t.Errorf("big body: status %d", rec.Code)
	}
}
