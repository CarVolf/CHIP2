package fixtures

import (
	_ "embed"
	"encoding/json"
	"math"
	"testing"
)

// golden.json was produced by running the prototype's own JavaScript
// (hash, trRng, geo, trSeries, pvRows) on the same fixture data, so these
// tests prove the Go port reproduces the design's numbers exactly.
//
//go:embed data/golden.json
var goldenJSON []byte

type golden struct {
	Hashes    map[string]float64 `json:"hashes"`
	Divisions [][3]any           `json:"divisions"`
	District0 [4]json.RawMessage `json:"district0"`
	Series    []float64          `json:"series"`
	PV0       [4]any             `json:"pv0"`
}

func loadGolden(t *testing.T) (*Data, golden) {
	t.Helper()
	d, err := Load()
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	var g golden
	if err := json.Unmarshal(goldenJSON, &g); err != nil {
		t.Fatalf("golden: %v", err)
	}
	return d, g
}

func near(a, b float64) bool { return math.Abs(a-b) < 1e-9*math.Max(1, math.Abs(b)) }

func TestHashMatchesPrototype(t *testing.T) {
	_, g := loadGolden(t)
	for in, want := range g.Hashes {
		if got := Hash(in); !near(got, want) {
			t.Errorf("Hash(%q) = %v, want %v", in, got, want)
		}
	}
}

func TestGeoMatchesPrototype(t *testing.T) {
	d, g := loadGolden(t)
	tree := BuildGeo(d.States["rajasthan"])
	if len(tree.Divisions) != len(g.Divisions) {
		t.Fatalf("divisions = %d, want %d", len(tree.Divisions), len(g.Divisions))
	}
	for i, want := range g.Divisions {
		got := tree.Divisions[i]
		if got.ID != want[0].(string) || got.Pct != int(want[1].(float64)) || got.Count != int(want[2].(float64)) {
			t.Errorf("division %d = {%s %d %d}, want %v", i, got.ID, got.Pct, got.Count, want)
		}
	}
	var b1 struct {
		ID, Name   string
		Pct, Count int
	}
	if err := json.Unmarshal(g.District0[3], &b1); err != nil {
		t.Fatal(err)
	}
	blk := tree.Divisions[0].Districts[0].Blocks[1]
	if blk.ID != b1.ID || blk.Name != b1.Name || blk.Pct != b1.Pct || blk.Count != b1.Count {
		t.Errorf("block = %+v, want %+v", blk, b1)
	}
	if got := len(tree.AllDistricts()); got != 33 {
		t.Errorf("Rajasthan districts = %d, want 33", got)
	}
}

func TestTrendSeriesMatchesPrototype(t *testing.T) {
	d, g := loadGolden(t)
	s := TrendSeries("dhs", d.Prog["dhs"].Meta[0], TrendCfg{Key: "30d", N: 30, Days: 30}, DefaultTrendGeo())
	want := g.Series
	got := append(append([]float64{}, s[:5]...), s[29])
	for i := range want {
		if !near(got[i], want[i]) {
			t.Errorf("series[%d] = %v, want %v", i, got[i], want[i])
		}
	}
}

func TestIndicatorRowsMatchPrototype(t *testing.T) {
	_, g := loadGolden(t)
	rows := IndicatorRows("dhs", 0, "Registered / Target Population", []string{g.PV0[0].(string)})
	r := rows[0]
	if r.A != int(g.PV0[1].(float64)) || r.B != int(g.PV0[2].(float64)) || !near(r.Pct, g.PV0[3].(float64)) {
		t.Errorf("row = %+v, want %v", r, g.PV0)
	}
	if r.Status != "low" {
		t.Errorf("status = %q, want low (56.9%%)", r.Status)
	}
}

func TestCascadeBreakdownConservesTotals(t *testing.T) {
	d, _ := loadGolden(t)
	tree := BuildGeo(d.States["rajasthan"])
	c := d.Cascades["dhs"][0]
	rows := CascadeBreakdown(tree, 0, c, 1, 0)
	if len(rows) != 33 {
		t.Fatalf("rows = %d", len(rows))
	}
	sum := 0
	for _, r := range rows {
		if r.Converted > r.Entered || r.Pct < 42 || r.Pct > 96 {
			t.Errorf("bad row %+v", r)
		}
		sum += r.Entered
	}
	// Rounding per district may drift slightly from the stage total.
	if diff := math.Abs(float64(sum) - c.Stages[0].Value); diff > float64(len(rows)) {
		t.Errorf("entered sum %d vs stage %v", sum, c.Stages[0].Value)
	}
}

func TestLoadRejectsNothingInShippedFixtures(t *testing.T) {
	d, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if len(d.Responsible()) == 0 || len(d.ActionTypeOptions()) == 0 {
		t.Fatal("action options empty")
	}
}

func TestColorsAreHex(t *testing.T) {
	d, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	check := func(what, c string) {
		if len(c) != 7 || c[0] != '#' {
			t.Errorf("%s colour %q is not #rrggbb", what, c)
		}
	}
	for _, p := range d.Programs {
		check(p.Key, p.Color)
	}
	for _, k := range d.KPIDefs {
		check(k.Label, k.Color)
	}
	for _, x := range d.Diseases {
		check(x.Name, x.Color)
	}
}

// Every district the dashboard reports on must have a shape on the map,
// except Palghar (carved out of Thane in 2014, after the 2011 boundaries).
func TestBoundariesCoverReportedDistricts(t *testing.T) {
	d, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	for _, key := range d.StateList {
		raw, _ := Boundaries(key)
		var b boundaryFile
		if err := json.Unmarshal(raw, &b); err != nil {
			t.Fatal(err)
		}
		have := map[string]bool{}
		for _, x := range b.Districts {
			have[x.Name] = true
		}
		for _, dist := range BuildGeo(d.States[key]).AllDistricts() {
			if !have[dist.Name] && dist.Name != "Palghar" {
				t.Errorf("%s: no boundary for district %q", key, dist.Name)
			}
		}
	}
}
