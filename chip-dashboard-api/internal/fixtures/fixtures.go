// Package fixtures holds the sample data the API serves until it is wired to
// the real CHIP database. The raw values come from the Samasta prototype
// (data/prototype.json, exported verbatim from its constants); gen.go ports
// the prototype's deterministic generators so every screen gets the same
// numbers the prototype shows.
package fixtures

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"strings"
	"time"
)

//go:embed data/prototype.json
var prototypeJSON []byte

// SampleData tells the web app to label its figures as sample data. Set it to
// false only once every endpoint serves real programme data.
const SampleData = true

// AsOf is the reference "today" the prototype's time series are anchored to.
var AsOf = time.Date(2026, time.August, 3, 0, 0, 0, 0, time.UTC)

type Metric struct {
	Label string  `json:"label"`
	Low   float64 `json:"low"`
	High  float64 `json:"high"`
}

type KPIDef struct {
	Label  string  `json:"label"`
	Target float64 `json:"target"`
	Fmt    string  `json:"fmt"`
	Color  string  `json:"color"`
	Trend  string  `json:"trend"`
	Up     bool    `json:"up"`
	Note   string  `json:"note"`
	Seed   int     `json:"seed"`
}

type Disease struct {
	Name  string  `json:"name"`
	V     float64 `json:"v"`
	Color string  `json:"color"`
}

type ProgramCard struct {
	Key         string  `json:"key"`
	Name        string  `json:"name"`
	Color       string  `json:"color"`
	Pct         float64 `json:"pct"`
	Target      string  `json:"target"`
	Pending     int     `json:"pending"`
	Updated     string  `json:"updated"`
	Status      string  `json:"status"`
	StatusLabel string  `json:"statusLabel"`
	CTA         string  `json:"cta"`
}

type Alert struct {
	Name      string `json:"name"`
	Desc      string `json:"desc"`
	Value     string `json:"value"`
	Delta     string `json:"delta"`
	Up        bool   `json:"up"`
	Bad       bool   `json:"bad"`
	Indicator string `json:"indicator"`
}

type AlertGroup struct {
	Label string  `json:"label"`
	Items []Alert `json:"items"`
}

type IndicatorGroup struct {
	Label string   `json:"label"`
	Items []string `json:"items"`
}

type TrendMeta struct {
	Key  string  `json:"key"`
	Name string  `json:"name"`
	Base float64 `json:"base"`
	Vol  float64 `json:"vol"`
	Cum  float64 `json:"cum"`
	Solo bool    `json:"solo,omitempty"`
}

type Program struct {
	Label        string           `json:"label"`
	Sub          string           `json:"sub"`
	DefaultRange string           `json:"defaultRange"`
	Groups       []AlertGroup     `json:"groups"`
	PvStats      []string         `json:"pvStats"`
	PvCols       []string         `json:"pvCols"`
	Pv           []IndicatorGroup `json:"pv"`
	Meta         []TrendMeta      `json:"meta"`
}

type DistrictDef struct {
	ID     string   `json:"id"`
	Name   string   `json:"name"`
	Blocks []string `json:"blocks"`
}

type DivisionDef struct {
	ID        string        `json:"id"`
	Name      string        `json:"name"`
	Districts []DistrictDef `json:"districts"`
}

type GeoTrend struct {
	Divisions []string            `json:"divisions"`
	Districts map[string][]string `json:"districts"`
	Blocks    map[string][]string `json:"blocks"`
	Sectors   map[string][]string `json:"sectors"`
}

type State struct {
	Key       string        `json:"key"`
	Name      string        `json:"name"`
	Short     string        `json:"short"`
	GeoDef    []DivisionDef `json:"geoDef"`
	GeoTrend  GeoTrend      `json:"geoTrend"`
	BlockWord string        `json:"blockWord"`
	AppName   string        `json:"appName"`
}

type Notification struct {
	Letter string `json:"letter"`
	Color  string `json:"color"`
	Title  string `json:"title"`
	Desc   string `json:"desc"`
	Rel    string `json:"rel"`
	Time   string `json:"time"`
	Unread bool   `json:"unread"`
}

type NotificationGroup struct {
	Label string         `json:"label"`
	Items []Notification `json:"items"`
}

// CascadeStage is stored as [name, value] in the prototype.
type CascadeStage struct {
	Name  string
	Value float64
}

func (c *CascadeStage) UnmarshalJSON(b []byte) error {
	var raw [2]json.RawMessage
	if err := json.Unmarshal(b, &raw); err != nil {
		return err
	}
	if err := json.Unmarshal(raw[0], &c.Name); err != nil {
		return err
	}
	return json.Unmarshal(raw[1], &c.Value)
}

type Cascade struct {
	Name   string
	Stages []CascadeStage
}

func (c *Cascade) UnmarshalJSON(b []byte) error {
	var raw [2]json.RawMessage
	if err := json.Unmarshal(b, &raw); err != nil {
		return err
	}
	if err := json.Unmarshal(raw[0], &c.Name); err != nil {
		return err
	}
	return json.Unmarshal(raw[1], &c.Stages)
}

type RangeDef struct {
	Key    string `json:"key"`
	Label  string `json:"label"`
	Period string `json:"period"`
	N      int    `json:"n"`
	Days   int    `json:"days"`
}

// Data is everything loaded from prototype.json.
type Data struct {
	Months        []string             `json:"MONTHS"`
	Metrics       map[string]Metric    `json:"METRICS"`
	KPIDefs       []KPIDef             `json:"KPI_DEFS"`
	Trend         []float64            `json:"TREND"`
	Reg           []float64            `json:"REG"`
	Diseases      []Disease            `json:"DISEASES"`
	Programs      []ProgramCard        `json:"PROGRAMS"`
	Prog          map[string]Program   `json:"PROG"`
	Resp          []string             `json:"RESP"`
	ActionTypes   []string             `json:"ACTION_TYPES"`
	Ranges        []RangeDef           `json:"RANGES"`
	States        map[string]State     `json:"STATES"`
	StateList     []string             `json:"STATE_LIST"`
	Notifications []NotificationGroup  `json:"NOTIFICATIONS"`
	Cascades      map[string][]Cascade `json:"CASCADES"`
	CVPeriods     []string             `json:"CV_PERIODS"`
}

// Load parses the embedded prototype data and checks the invariants the
// generators rely on, so a bad fixture fails at startup, not mid-request.
func Load() (*Data, error) {
	var d Data
	if err := json.Unmarshal(prototypeJSON, &d); err != nil {
		return nil, fmt.Errorf("parse prototype fixtures: %w", err)
	}
	if len(d.StateList) == 0 {
		return nil, fmt.Errorf("fixtures: no states")
	}
	for _, k := range d.StateList {
		st, ok := d.States[k]
		if !ok || len(st.GeoDef) == 0 {
			return nil, fmt.Errorf("fixtures: state %q missing or has no geography", k)
		}
	}
	for _, p := range d.Programs {
		prog, ok := d.Prog[p.Key]
		if !ok || len(prog.Meta) == 0 {
			return nil, fmt.Errorf("fixtures: program %q missing or has no trend indicators", p.Key)
		}
		if len(d.Cascades[p.Key]) == 0 {
			return nil, fmt.Errorf("fixtures: program %q has no cascades", p.Key)
		}
		for _, c := range d.Cascades[p.Key] {
			if len(c.Stages) < 2 {
				return nil, fmt.Errorf("fixtures: cascade %q needs at least 2 stages", c.Name)
			}
		}
	}
	if len(d.ActionTypes) < 2 || len(d.Resp) < 2 {
		return nil, fmt.Errorf("fixtures: action options missing")
	}
	if err := d.resolveColors(); err != nil {
		return nil, err
	}
	if err := d.checkBoundaries(); err != nil {
		return nil, err
	}
	return &d, nil
}

// prototypeColors are the prototype's CSS colour tokens that its data
// references as var(--…). The API returns plain hex so clients need no
// knowledge of the prototype's stylesheet.
var prototypeColors = map[string]string{
	"var(--color-chart-1)":              "#9333EA",
	"var(--color-chart-2)":              "#2563EB",
	"var(--color-chart-3)":              "#D9A401",
	"var(--color-chart-4)":              "#0EA5E9",
	"var(--color-chart-5)":              "#EA580C",
	"var(--color-error)":                "#E42D23",
	"var(--color-secondary)":            "#C95F2A",
	"var(--color-program-ch)":           "#EA580C",
	"var(--color-program-dhs)":          "#D9A401",
	"var(--color-program-fp)":           "#9333EA",
	"var(--color-program-mh)":           "#FF00A1",
	"var(--color-program-geography)":    "#2563EB",
	"var(--color-program-user-profile)": "#16A34A",
}

func resolveColor(c string) (string, error) {
	if strings.HasPrefix(c, "#") {
		return c, nil
	}
	if hex, ok := prototypeColors[c]; ok {
		return hex, nil
	}
	return "", fmt.Errorf("fixtures: unknown colour token %q", c)
}

func (d *Data) resolveColors() error {
	var err error
	for i := range d.Programs {
		if d.Programs[i].Color, err = resolveColor(d.Programs[i].Color); err != nil {
			return err
		}
	}
	for i := range d.KPIDefs {
		if d.KPIDefs[i].Color, err = resolveColor(d.KPIDefs[i].Color); err != nil {
			return err
		}
	}
	for i := range d.Diseases {
		if d.Diseases[i].Color, err = resolveColor(d.Diseases[i].Color); err != nil {
			return err
		}
	}
	return nil
}

// Responsible returns the selectable "who is responsible" options (the
// prototype's first entry is a placeholder).
func (d *Data) Responsible() []string { return d.Resp[1:] }

// ActionTypeOptions returns the selectable action types plus "Other".
func (d *Data) ActionTypeOptions() []string { return d.ActionTypes[1:] }
