package httpapi

import (
	"errors"
	"fmt"
	"math"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/sufiyanKB/chip-2.0/chip-dashboard-api/internal/fixtures"
	"github.com/sufiyanKB/chip-2.0/chip-dashboard-api/internal/store"
)

// ---------------------------------------------------------------------------
// Global
// ---------------------------------------------------------------------------

type stateInfo struct {
	Key       string `json:"key"`
	Name      string `json:"name"`
	Short     string `json:"short"`
	AppName   string `json:"appName"`
	Districts int    `json:"districts"`
}

type programInfo struct {
	Key   string `json:"key"`
	Name  string `json:"name"`
	Color string `json:"color"`
}

func (s *Server) handleMeta(w http.ResponseWriter, r *http.Request) {
	// Users only have access to their own state.
	u := currentUser(r)
	states := make([]stateInfo, 0, 1)
	for _, k := range s.data.StateList {
		if k != u.State {
			continue
		}
		st := s.data.States[k]
		states = append(states, stateInfo{k, st.Name, st.Short, st.AppName, len(s.geo[k].AllDistricts())})
	}
	programs := make([]programInfo, 0, len(s.data.Programs))
	for _, p := range s.data.Programs {
		programs = append(programs, programInfo{p.Key, p.Name, p.Color})
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"states":       states,
		"defaultState": u.State,
		"programs":     programs,
		"asOf":         fixtures.AsOf.Format(time.DateOnly),
		"sampleData":   fixtures.SampleData,
	})
}

func (s *Server) handleNotifications(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{"groups": s.data.Notifications})
}

func (s *Server) handleActionOptions(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"responsible": s.data.Responsible(), // sample names; no longer used by the web app
		"types":       s.data.ActionTypeOptions(),
	})
}

// ---------------------------------------------------------------------------
// State overview
// ---------------------------------------------------------------------------

type kpi struct {
	fixtures.KPIDef
	Spark []float64 `json:"spark"`
}

type districtValue struct {
	Name  string  `json:"name"`
	Value float64 `json:"value"`
}

func (s *Server) handleOverview(w http.ResponseWriter, r *http.Request, sc stateCtx) {
	metricKey := r.URL.Query().Get("metric")
	if metricKey == "" {
		metricKey = "anc"
	}
	m, ok := s.data.Metrics[metricKey]
	if !ok {
		writeError(w, http.StatusBadRequest, "invalid_metric", "metric must be one of anc, imm, ncd")
		return
	}
	kpis := make([]kpi, 0, len(s.data.KPIDefs))
	for _, k := range s.data.KPIDefs {
		kpis = append(kpis, kpi{k, fixtures.KPISpark(k.Label)})
	}
	districts := sc.geo.AllDistricts()
	values := make([]districtValue, 0, len(districts))
	for _, d := range districts {
		values = append(values, districtValue{d.Name, fixtures.DistrictMetricValue(metricKey, m, d.Name)})
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"state":               sc.state.Name,
		"hero":                fixtures.OverviewHero,
		"programs":            s.data.Programs,
		"quickActions":        fixtures.QuickActions,
		"kpis":                kpis,
		"coverageTrend":       map[string]any{"months": s.data.Months, "values": s.data.Trend, "target": 95},
		"registrations":       map[string]any{"months": s.data.Months, "thousands": s.data.Reg},
		"diseases":            s.data.Diseases,
		"metric":              map[string]any{"key": metricKey, "label": m.Label, "low": m.Low, "high": m.High, "districts": values},
		"insights":            fixtures.Insights,
		"insightsGeneratedAt": fixtures.InsightsGeneratedAt,
		"recommendedActions":  fixtures.RecommendedActions,
		"attention":           fixtures.Attention,
		"activity":            fixtures.RecentActivity,
	})
}

func (s *Server) handleGeo(w http.ResponseWriter, _ *http.Request, sc stateCtx) {
	// trendFilters is the (coarser) hierarchy the Trend View filters by.
	writeJSON(w, http.StatusOK, map[string]any{"state": sc.state.Name, "divisions": sc.geo.Divisions, "trendFilters": sc.state.GeoTrend})
}

// handleBoundaries serves the state's district polygons (lon/lat rings).
// The data is static, so let browsers cache it.
func (s *Server) handleBoundaries(w http.ResponseWriter, _ *http.Request, sc stateCtx) {
	raw, err := fixtures.Boundaries(sc.key)
	if err != nil {
		writeError(w, http.StatusNotFound, "no_boundaries", "no boundary data for this state")
		return
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "public, max-age=86400")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(raw)
}

// ---------------------------------------------------------------------------
// Program
// ---------------------------------------------------------------------------

type indicatorItem struct {
	Index   int    `json:"index"`
	Name    string `json:"name"`
	Summary string `json:"summary"`
}

type indicatorGroup struct {
	Label string          `json:"label"`
	Items []indicatorItem `json:"items"`
}

type alertItem struct {
	Index int `json:"index"`
	fixtures.Alert
}

type alertGroup struct {
	Label string      `json:"label"`
	Items []alertItem `json:"items"`
}

type cascadeStage struct {
	Name  string  `json:"name"`
	Value float64 `json:"value"`
}

type cascadeInfo struct {
	Index  int            `json:"index"`
	Name   string         `json:"name"`
	Stages []cascadeStage `json:"stages"`
}

// indicatorGroups returns the program's indicator rail; programs without a
// curated list fall back to their trend indicators (as the prototype does).
func indicatorGroups(p fixtures.Program) []fixtures.IndicatorGroup {
	if len(p.Pv) > 0 {
		return p.Pv
	}
	names := make([]string, 0, len(p.Meta))
	for _, m := range p.Meta {
		names = append(names, m.Name)
	}
	return []fixtures.IndicatorGroup{{Label: "Key indicators", Items: names}}
}

type flatIndicator struct {
	name, group string
}

func flatIndicators(p fixtures.Program) []flatIndicator {
	var out []flatIndicator
	for _, g := range indicatorGroups(p) {
		for _, n := range g.Items {
			out = append(out, flatIndicator{n, g.Label})
		}
	}
	return out
}

func (s *Server) handleProgram(w http.ResponseWriter, _ *http.Request, pc programCtx) {
	p := pc.program
	idx := 0
	groups := []indicatorGroup{}
	for _, g := range indicatorGroups(p) {
		ig := indicatorGroup{Label: g.Label}
		for _, n := range g.Items {
			ig.Items = append(ig.Items, indicatorItem{idx, n, fixtures.IndicatorSummary(n)})
			idx++
		}
		groups = append(groups, ig)
	}
	ai := 0
	alerts := []alertGroup{}
	for _, g := range p.Groups {
		ag := alertGroup{Label: g.Label}
		for _, a := range g.Items {
			ag.Items = append(ag.Items, alertItem{ai, a})
			ai++
		}
		alerts = append(alerts, ag)
	}
	cascades := []cascadeInfo{}
	for i, c := range s.data.Cascades[pc.key] {
		ci := cascadeInfo{Index: i, Name: c.Name}
		for _, st := range c.Stages {
			ci.Stages = append(ci.Stages, cascadeStage{st.Name, st.Value})
		}
		cascades = append(cascades, ci)
	}
	type trendInd struct {
		Key  string `json:"key"`
		Name string `json:"name"`
		Solo bool   `json:"solo"`
	}
	trend := make([]trendInd, 0, len(p.Meta))
	for _, m := range p.Meta {
		trend = append(trend, trendInd{m.Key, m.Name, m.Solo})
	}
	defRange := p.DefaultRange
	if defRange == "" {
		defRange = "30d"
	}
	statLabels := p.PvStats
	if len(statLabels) < 2 {
		statLabels = []string{"Registered Population", "Estimated Population"}
	}
	colLabels := p.PvCols
	if len(colLabels) < 2 {
		colLabels = statLabels
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"key":             pc.key,
		"label":           p.Label,
		"sub":             strings.ReplaceAll(p.Sub, "Karnataka", pc.state.Name),
		"color":           pc.card.Color,
		"defaultRange":    defRange,
		"statLabels":      statLabels,
		"colLabels":       colLabels,
		"indicatorGroups": groups,
		"alertGroups":     alerts,
		"trendIndicators": trend,
		"cascades":        cascades,
		"cascadePeriods":  s.data.CVPeriods,
	})
}

func pathIndex(w http.ResponseWriter, r *http.Request, n int) (int, bool) {
	i, err := strconv.Atoi(r.PathValue("index"))
	if err != nil || i < 0 || i >= n {
		writeError(w, http.StatusNotFound, "unknown_index", fmt.Sprintf("index must be between 0 and %d", n-1))
		return 0, false
	}
	return i, true
}

func queryInt(r *http.Request, name string, def, lo, hi int) (int, error) {
	v := r.URL.Query().Get(name)
	if v == "" {
		return def, nil
	}
	i, err := strconv.Atoi(v)
	if err != nil || i < lo || i > hi {
		return 0, fmt.Errorf("%s must be an integer between %d and %d", name, lo, hi)
	}
	return i, nil
}

func (s *Server) handleIndicator(w http.ResponseWriter, r *http.Request, pc programCtx) {
	flat := flatIndicators(pc.program)
	i, ok := pathIndex(w, r, len(flat))
	if !ok {
		return
	}
	ind := flat[i]
	districts := pc.geo.AllDistricts()
	names := make([]string, len(districts))
	for j, d := range districts {
		names[j] = d.Name
	}
	rows := fixtures.IndicatorRows(pc.key, i, ind.name, names)
	var sumA, sumB int
	var sumPct float64
	for _, row := range rows {
		sumA += row.A
		sumB += row.B
		sumPct += row.Pct
	}
	isSR := ind.name == "Sex Ratio"
	totals := map[string]any{"a": sumA, "b": sumB}
	if len(rows) > 0 {
		totals["average"] = sumPct / float64(len(rows))
	}
	if isSR {
		if sumA > 0 {
			totals["ratio"] = math.Round(float64(sumB) / float64(sumA) * 1000)
		}
	} else if sumB > 0 {
		totals["pct"] = float64(sumA) / float64(sumB) * 100
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"index":      i,
		"name":       ind.name,
		"group":      ind.group,
		"isSexRatio": isSR,
		"rows":       rows,
		"totals":     totals,
	})
}

func (s *Server) handleCascade(w http.ResponseWriter, r *http.Request, pc programCtx) {
	cs := s.data.Cascades[pc.key]
	ci, ok := pathIndex(w, r, len(cs))
	if !ok {
		return
	}
	c := cs[ci]
	stage, err := queryInt(r, "stage", 1, 1, len(c.Stages)-1)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_stage", err.Error())
		return
	}
	period, err := queryInt(r, "period", 0, 0, len(s.data.CVPeriods)-1)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_period", err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"index":     ci,
		"name":      c.Name,
		"stage":     stage,
		"period":    period,
		"previous":  fixtures.CascadePrevious(c, period),
		"districts": fixtures.CascadeBreakdown(pc.geo, ci, c, stage, period),
	})
}

// ---------------------------------------------------------------------------
// Trend
// ---------------------------------------------------------------------------

const maxCustomDays = 3 * 366

func (s *Server) handleTrend(w http.ResponseWriter, r *http.Request, pc programCtx) {
	q := r.URL.Query()
	rangeKey := q.Get("range")
	if rangeKey == "" {
		rangeKey = "30d"
	}
	var cfg fixtures.TrendCfg
	var from time.Time
	granularity := "day"
	switch rangeKey {
	case "30d", "12w", "12m":
		i := slices.IndexFunc(s.data.Ranges, func(x fixtures.RangeDef) bool { return x.Key == rangeKey })
		rd := s.data.Ranges[i]
		cfg = fixtures.TrendCfg{Key: rd.Key, N: rd.N, Days: rd.Days}
		if rangeKey == "12w" {
			granularity = "week"
		} else if rangeKey == "12m" {
			granularity = "month"
		}
	case "custom":
		f, err1 := time.Parse(time.DateOnly, q.Get("from"))
		t, err2 := time.Parse(time.DateOnly, q.Get("to"))
		if err1 != nil || err2 != nil {
			writeError(w, http.StatusBadRequest, "invalid_range", "custom range needs from and to as YYYY-MM-DD")
			return
		}
		if t.Before(f) || t.After(fixtures.AsOf) {
			writeError(w, http.StatusBadRequest, "invalid_range", "from must not be after to, and to must not be after "+fixtures.AsOf.Format(time.DateOnly))
			return
		}
		span := int(t.Sub(f).Hours()/24) + 1
		if span > maxCustomDays {
			writeError(w, http.StatusBadRequest, "invalid_range", "custom range can be at most 3 years")
			return
		}
		span = max(2, span)
		step := 30
		if span <= 92 {
			step = 1
		} else if span <= 400 {
			step = 7
		}
		if step == 7 {
			granularity = "week"
		} else if step == 30 {
			granularity = "month"
		}
		cfg = fixtures.TrendCfg{Key: "custom", N: max(2, int(math.Ceil(float64(span)/float64(step)))), Days: span, Step: step}
		from = f
	default:
		writeError(w, http.StatusBadRequest, "invalid_range", "range must be one of 30d, 12w, 12m, custom")
		return
	}

	geo, err := parseTrendGeo(q.Get("division"), q.Get("district"), q.Get("block"), q.Get("sector"), pc.state.GeoTrend)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_geography", err.Error())
		return
	}

	dates := make([]string, cfg.N)
	for i := 0; i < cfg.N; i++ {
		var d time.Time
		switch cfg.Key {
		case "12m":
			d = time.Date(2026, time.Month(8-(cfg.N-1-i)), 1, 0, 0, 0, 0, time.UTC)
		case "custom":
			d = from.AddDate(0, 0, i*cfg.Step)
		case "12w":
			d = fixtures.AsOf.AddDate(0, 0, -(cfg.N-1-i)*7)
		default:
			d = fixtures.AsOf.AddDate(0, 0, -(cfg.N - 1 - i))
		}
		dates[i] = d.Format(time.DateOnly)
	}

	type summary struct {
		Last30     float64 `json:"last30"`
		Cumulative float64 `json:"cumulative"`
	}
	series := map[string][]float64{}
	summaries := map[string]summary{}
	scale := geo.Scale()
	r30 := s.data.Ranges[0]
	for _, m := range pc.program.Meta {
		series[m.Key] = fixtures.TrendSeries(pc.key, m, cfg, geo)
		rail := series[m.Key]
		if cfg.Key != "30d" {
			rail = fixtures.TrendSeries(pc.key, m, fixtures.TrendCfg{Key: r30.Key, N: r30.N, Days: r30.Days}, geo)
		}
		total := 0.0
		for _, v := range rail {
			total += v
		}
		summaries[m.Key] = summary{Last30: total, Cumulative: math.Max(total*1.6, m.Cum*scale)}
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"range":       rangeKey,
		"granularity": granularity,
		"dates":       dates,
		"series":      series,
		"summaries":   summaries,
		"geography": map[string]string{
			"state": pc.state.Name, "division": geo.Division, "district": geo.District, "block": geo.Block, "sector": geo.Sector,
		},
	})
}

// parseTrendGeo validates a division → district → block → sector filter
// against the state's hierarchy. Empty values mean "all".
func parseTrendGeo(division, district, block, sector string, gt fixtures.GeoTrend) (fixtures.TrendGeo, error) {
	g := fixtures.DefaultTrendGeo()
	if division == "" {
		if district != "" || block != "" || sector != "" {
			return g, fmt.Errorf("choose a division before a district, taluk or sector")
		}
		return g, nil
	}
	if !slices.Contains(gt.Divisions, division) {
		return g, fmt.Errorf("unknown division")
	}
	g.Division = division
	if district == "" {
		if block != "" || sector != "" {
			return g, fmt.Errorf("choose a district before a taluk or sector")
		}
		return g, nil
	}
	if !slices.Contains(gt.Districts[division], district) {
		return g, fmt.Errorf("district is not in that division")
	}
	g.District = district
	if block == "" {
		if sector != "" {
			return g, fmt.Errorf("choose a taluk before a sector")
		}
		return g, nil
	}
	if !slices.Contains(gt.Blocks[district], block) {
		return g, fmt.Errorf("taluk is not in that district")
	}
	g.Block = block
	if sector == "" {
		return g, nil
	}
	if !slices.Contains(gt.Sectors[block], sector) {
		return g, fmt.Errorf("sector is not in that taluk")
	}
	g.Sector = sector
	return g, nil
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

type createActionReq struct {
	Program     string          `json:"program"`
	Indicator   string          `json:"indicator"`
	Geography   store.Geography `json:"geography"`
	InitiatedOn string          `json:"initiatedOn"`
	ExpectedBy  string          `json:"expectedBy"`
	Target      string          `json:"target"`
	Responsible string          `json:"responsible"`
	Types       []string        `json:"types"`
	OtherText   string          `json:"otherText"`
}

var geoLevels = []string{"State", "Division", "District", "Taluk", "Block", "PHC"}

func validText(s string, max int) bool {
	s = strings.TrimSpace(s)
	return s != "" && utf8.RuneCountInString(s) <= max
}

func (s *Server) validateAction(req *createActionReq) map[string]string {
	errs := map[string]string{}
	if _, ok := s.data.Prog[req.Program]; !ok {
		errs["program"] = "unknown program"
	}
	if !validText(req.Indicator, 200) {
		errs["indicator"] = "required, at most 200 characters"
	}
	if !validText(req.Geography.Name, 200) {
		errs["geography.name"] = "required, at most 200 characters"
	}
	if !slices.Contains(geoLevels, req.Geography.Level) {
		errs["geography.level"] = "must be one of " + strings.Join(geoLevels, ", ")
	}
	if utf8.RuneCountInString(req.Geography.Value) > 40 {
		errs["geography.value"] = "at most 40 characters"
	}
	start, err1 := time.Parse(time.DateOnly, req.InitiatedOn)
	end, err2 := time.Parse(time.DateOnly, req.ExpectedBy)
	if err1 != nil {
		errs["initiatedOn"] = "must be a date (YYYY-MM-DD)"
	}
	if err2 != nil {
		errs["expectedBy"] = "must be a date (YYYY-MM-DD)"
	}
	if err1 == nil && err2 == nil && end.Before(start) {
		errs["expectedBy"] = "must be on or after the date of initiation"
	}
	if utf8.RuneCountInString(req.Target) > 40 {
		errs["target"] = "at most 40 characters"
	}
	if !validText(req.Responsible, 100) {
		errs["responsible"] = "enter who is responsible, at most 100 characters"
	}
	// Postgres can't store NUL characters or the year 0.
	for field, v := range map[string]string{
		"indicator": req.Indicator, "geography.name": req.Geography.Name, "geography.value": req.Geography.Value,
		"target": req.Target, "responsible": req.Responsible, "otherText": req.OtherText,
	} {
		if strings.ContainsRune(v, 0) {
			errs[field] = "contains an invalid character"
		}
	}
	if err1 == nil && start.Year() < 2000 {
		errs["initiatedOn"] = "must be in 2000 or later"
	}
	opts := s.data.ActionTypeOptions()
	if len(req.Types) == 0 || len(req.Types) > len(opts) {
		errs["types"] = "choose at least one type of action"
	} else {
		seen := map[string]bool{}
		for _, t := range req.Types {
			if !slices.Contains(opts, t) || seen[t] {
				errs["types"] = "unknown or repeated type of action"
				break
			}
			seen[t] = true
		}
		if seen["Other"] && !validText(req.OtherText, 500) {
			errs["otherText"] = "describe the other action (at most 500 characters)"
		}
	}
	if !slices.Contains(req.Types, "Other") {
		req.OtherText = ""
	}
	return errs
}

func (s *Server) handleCreateAction(w http.ResponseWriter, r *http.Request, sc stateCtx) {
	var req createActionReq
	if !decodeJSON(w, r, &req) {
		return
	}
	if errs := s.validateAction(&req); len(errs) > 0 {
		writeJSON(w, http.StatusUnprocessableEntity, map[string]any{
			"error":  map[string]string{"code": "validation_failed", "message": "some fields are invalid"},
			"fields": errs,
		})
		return
	}
	a, err := s.store.CreateAction(r.Context(), store.Action{
		State: sc.key, Program: req.Program, Indicator: strings.TrimSpace(req.Indicator),
		Geography:   store.Geography{Name: strings.TrimSpace(req.Geography.Name), Level: req.Geography.Level, Value: strings.TrimSpace(req.Geography.Value)},
		InitiatedOn: req.InitiatedOn, ExpectedBy: req.ExpectedBy, Target: strings.TrimSpace(req.Target),
		Responsible: strings.TrimSpace(req.Responsible), Types: req.Types, OtherText: strings.TrimSpace(req.OtherText),
		CreatedBy: store.Creator{ID: currentUser(r).ID, Name: currentUser(r).Name},
	})
	if err != nil {
		if _, full := err.(store.ErrFull); full {
			writeError(w, http.StatusServiceUnavailable, "store_full", err.Error())
			return
		}
		s.log.Error("create action", "err", err)
		writeError(w, http.StatusInternalServerError, "internal", "could not save the action")
		return
	}
	writeJSON(w, http.StatusCreated, a)
}

func (s *Server) handleListActions(w http.ResponseWriter, r *http.Request, sc stateCtx) {
	list, err := s.store.ListActions(r.Context(), sc.key)
	if err != nil {
		s.log.Error("list actions", "err", err)
		writeError(w, http.StatusInternalServerError, "internal", "could not load actions")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"actions": list})
}

// handleActionStatus marks an action done or reopens it. Allowed for the
// person who raised it and for State Admins (requireUser has already checked
// that the user belongs to the state).
func (s *Server) handleActionStatus(w http.ResponseWriter, r *http.Request, sc stateCtx) {
	var req struct {
		Status string `json:"status"`
	}
	if !decodeJSON(w, r, &req) {
		return
	}
	if req.Status != store.StatusOpen && req.Status != store.StatusDone {
		writeError(w, http.StatusBadRequest, "invalid_status", "status must be open or done")
		return
	}
	id, u := r.PathValue("id"), currentUser(r)
	a, err := s.store.Action(r.Context(), sc.key, id)
	if err == nil && a.CreatedBy.ID != u.ID && !u.IsAdmin() {
		writeError(w, http.StatusForbidden, "forbidden", "only the person who raised this action or a State Admin can change it")
		return
	}
	if err == nil {
		a, err = s.store.SetActionStatus(r.Context(), sc.key, id, req.Status, store.Creator{ID: u.ID, Name: u.Name}, time.Now())
	}
	switch {
	case errors.Is(err, store.ErrNotFound):
		writeError(w, http.StatusNotFound, "not_found", "no such action")
	case err != nil:
		s.log.Error("set action status", "err", err)
		writeError(w, http.StatusInternalServerError, "internal", "could not update the action")
	default:
		s.log.Info("action status set", "user_id", u.ID, "action_id", a.ID, "status", a.Status)
		writeJSON(w, http.StatusOK, a)
	}
}
