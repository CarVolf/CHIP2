package fixtures

import (
	"math"
	"strconv"
	"unicode/utf16"
)

// ---------------------------------------------------------------------------
// Deterministic pseudo-random helpers, ported bit-for-bit from the prototype
// so the API reproduces the numbers the design shows. They operate on UTF-16
// code units because JavaScript's charCodeAt does.
// ---------------------------------------------------------------------------

// Hash is the prototype's FNV-1a style hash, normalised to [0, 1].
func Hash(s string) float64 {
	h := uint32(2166136261)
	for _, c := range utf16.Encode([]rune(s)) {
		h ^= uint32(c)
		h *= 16777619
	}
	return float64(h) / 4294967295
}

// Rng is the prototype's mulberry32 generator (trRng).
type Rng struct{ a uint32 }

func NewRng(seed int64) *Rng { return &Rng{a: uint32(seed)} }

func (r *Rng) Next() float64 {
	r.a += 0x6D2B79F5
	t := (r.a ^ (r.a >> 15)) * (1 | r.a)
	t = (t + (t^(t>>7))*(61|t)) ^ t
	return float64(t^(t>>14)) / 4294967296
}

func jsRound(v float64) float64 { return math.Floor(v + 0.5) }

// ---------------------------------------------------------------------------
// Geography tree (prototype: geo())
// ---------------------------------------------------------------------------

type PHC struct {
	Name  string `json:"name"`
	Pct   int    `json:"pct"`
	Count int    `json:"count"`
}

type Block struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Pct   int    `json:"pct"`
	Count int    `json:"count"`
	PHCs  []PHC  `json:"phcs"`
}

type District struct {
	ID         string  `json:"id"`
	DivisionID string  `json:"divisionId"`
	Name       string  `json:"name"`
	Pct        int     `json:"pct"`
	Count      int     `json:"count"`
	Blocks     []Block `json:"blocks"`
}

type Division struct {
	ID        string     `json:"id"`
	Name      string     `json:"name"`
	Pct       int        `json:"pct"`
	Count     int        `json:"count"`
	Districts []District `json:"districts"`
}

type GeoTree struct {
	Divisions []Division `json:"divisions"`
}

// AllDistricts flattens the tree in display order.
func (g GeoTree) AllDistricts() []District {
	var out []District
	for _, v := range g.Divisions {
		out = append(out, v.Districts...)
	}
	return out
}

type weighted interface{ weight() (pct, count int) }

func (p PHC) weight() (int, int)      { return p.Pct, p.Count }
func (b Block) weight() (int, int)    { return b.Pct, b.Count }
func (d District) weight() (int, int) { return d.Pct, d.Count }

func wAvg[T weighted](items []T) (pct, total int) {
	sum := 0.0
	for _, it := range items {
		p, c := it.weight()
		total += c
		sum += float64(p * c)
	}
	den := total
	if den == 0 {
		den = 1
	}
	return int(jsRound(sum / float64(den))), total
}

// BuildGeo builds the division → district → block → PHC tree with coverage
// percentages and counts, exactly as the prototype's geo() does.
func BuildGeo(st State) GeoTree {
	pctOf := func(s string) int { return 34 + int(math.Floor(Hash(s)*56)) }
	countOf := func(s string) int { return 90 + int(math.Floor(Hash(s+"c")*900)) }
	var tree GeoTree
	for _, v := range st.GeoDef {
		div := Division{ID: v.ID, Name: v.Name}
		for _, d := range v.Districts {
			dist := District{ID: d.ID, DivisionID: v.ID, Name: d.Name}
			for bi, bn := range d.Blocks {
				n := 3 + bi%2
				phcs := make([]PHC, n)
				for pi := 0; pi < n; pi++ {
					pn := bn + " PHC " + string(rune('A'+pi))
					phcs[pi] = PHC{Name: pn, Pct: pctOf(pn), Count: countOf(pn)}
				}
				pct, count := wAvg(phcs)
				dist.Blocks = append(dist.Blocks, Block{ID: d.ID + "-b" + strconv.Itoa(bi), Name: bn + st.BlockWord, Pct: pct, Count: count, PHCs: phcs})
			}
			dist.Pct, dist.Count = wAvg(dist.Blocks)
			div.Districts = append(div.Districts, dist)
		}
		div.Pct, div.Count = wAvg(div.Districts)
		tree.Divisions = append(tree.Divisions, div)
	}
	return tree
}

// ---------------------------------------------------------------------------
// State overview: district metric values (prototype: districtValue())
// ---------------------------------------------------------------------------

var forcedMetric = map[string]map[string]float64{
	"anc": {"Yadgir": 51.2, "Raichur": 52.8, "Kalaburagi": 54.1, "Udupi": 91.4, "Dakshina Kannada": 89.6, "Bengaluru Urban": 84.3, "Koppal": 56.9, "Bidar": 58.4},
	"imm": {"Yadgir": 79.8, "Raichur": 81.2, "Udupi": 98.6, "Dakshina Kannada": 97.9, "Kalaburagi": 82.4},
	"ncd": {"Yadgir": 36.4, "Raichur": 38.1, "Udupi": 86.2, "Bengaluru Urban": 81.7, "Kalaburagi": 41.3},
}

func DistrictMetricValue(metricKey string, m Metric, district string) float64 {
	if v, ok := forcedMetric[metricKey][district]; ok {
		return v
	}
	return m.Low + Hash(district+metricKey)*(m.High-m.Low)
}

// KPISpark returns the 12-point sparkline shape for a KPI (0..1 scale).
func KPISpark(label string) []float64 {
	pts := make([]float64, 12)
	for i := range pts {
		base := 0.45 + 0.5*(float64(i)/11)
		pts[i] = base + (Hash(label+strconv.Itoa(i))-0.5)*0.22
	}
	return pts
}

// ---------------------------------------------------------------------------
// Program view (prototype: pvRows(), pvVals())
// ---------------------------------------------------------------------------

var pvFactor = map[string]float64{"dhs": 0.03, "fp": 0.013, "mh": 0.0035, "ch": 0.0028, "ncd": 0.03, "imm": 0.0022}

type IndicatorRow struct {
	District string  `json:"district"`
	A        int     `json:"a"`
	B        int     `json:"b"`
	Pct      float64 `json:"pct"`
	Status   string  `json:"status"` // better | average | low
}

// IndicatorSummary is the value shown beside an indicator in the left rail.
func IndicatorSummary(name string) string {
	if name == "Sex Ratio" {
		return "F-956/1000"
	}
	return strconv.Itoa(72+int(jsRound(Hash(name)*26))) + "%"
}

// IndicatorRows returns one row per district for the selected indicator.
// For "Sex Ratio" A/B are male/female population and Pct is females per
// 1,000 males divided by 10; otherwise A/B are achieved/target.
func IndicatorRows(program string, indicatorIdx int, indicatorName string, districts []string) []IndicatorRow {
	factor, ok := pvFactor[program]
	if !ok {
		factor = 0.03
	}
	idx := strconv.Itoa(indicatorIdx)
	rows := make([]IndicatorRow, 0, len(districts))
	for _, name := range districts {
		pop := 800000 + Hash(name+"pop")*2600000
		est := int(jsRound(pop * factor))
		pct := 52 + Hash(name+idx+"p")*46
		reg := int(jsRound(float64(est) * (pct / 100)))
		status := "low"
		if pct >= 85 {
			status = "better"
		} else if pct >= 70 {
			status = "average"
		}
		row := IndicatorRow{District: name, A: reg, B: est, Pct: pct, Status: status}
		if indicatorName == "Sex Ratio" {
			ratio := jsRound(900 + Hash(name+"sr")*80)
			male := int(jsRound(float64(est) / (1 + ratio/1000)))
			st := "low"
			if ratio >= 950 {
				st = "better"
			} else if ratio >= 920 {
				st = "average"
			}
			row = IndicatorRow{District: name, A: male, B: est - male, Pct: ratio / 10, Status: st}
		}
		rows = append(rows, row)
	}
	return rows
}

// ---------------------------------------------------------------------------
// Cascade view (prototype: cvVals())
// ---------------------------------------------------------------------------

type CascadeBlockRow struct {
	Name      string `json:"name"`
	Pct       int    `json:"pct"`
	Entered   int    `json:"entered"`
	Converted int    `json:"converted"`
	Status    string `json:"status"`
}

type CascadeDistrictRow struct {
	ID        string            `json:"id"`
	Name      string            `json:"name"`
	Pct       int               `json:"pct"`
	Entered   int               `json:"entered"`
	Converted int               `json:"converted"`
	Status    string            `json:"status"` // ok | mid | low
	Blocks    []CascadeBlockRow `json:"blocks"`
}

func conversionStatus(p int) string {
	switch {
	case p >= 80:
		return "ok"
	case p >= 65:
		return "mid"
	default:
		return "low"
	}
}

// CascadePrevious returns each stage's value for the comparison period.
func CascadePrevious(c Cascade, period int) []int {
	out := make([]int, len(c.Stages))
	p := strconv.Itoa(period)
	for i, s := range c.Stages {
		out[i] = int(jsRound(s.Value * (0.86 + Hash(s.Name+":prev:"+p)*0.12)))
	}
	return out
}

// CascadeBreakdown splits the transition into stage `stage` (from stage-1)
// across districts and their blocks. stage must be >= 1.
func CascadeBreakdown(tree GeoTree, cascadeIdx int, c Cascade, stage, period int) []CascadeDistrictRow {
	prevVal := c.Stages[stage-1].Value
	districts := tree.AllDistricts()
	total := 0
	for _, d := range districts {
		total += d.Count
	}
	if total == 0 {
		total = 1
	}
	key := ":" + strconv.Itoa(cascadeIdx) + ":" + strconv.Itoa(stage) + ":" + strconv.Itoa(period)
	rows := make([]CascadeDistrictRow, 0, len(districts))
	for _, d := range districts {
		pct := min(96, 42+int(math.Floor(Hash(d.Name+key)*54)))
		entered := int(jsRound(prevVal * float64(d.Count) / float64(total)))
		converted := int(jsRound(float64(entered) * float64(pct) / 100))
		bTot := 0
		for _, b := range d.Blocks {
			bTot += b.Count
		}
		if bTot == 0 {
			bTot = 1
		}
		blocks := make([]CascadeBlockRow, 0, len(d.Blocks))
		for _, b := range d.Blocks {
			bp := min(97, 40+int(math.Floor(Hash(b.Name+key)*56)))
			be := int(jsRound(float64(entered) * float64(b.Count) / float64(bTot)))
			bc := int(jsRound(float64(be) * float64(bp) / 100))
			blocks = append(blocks, CascadeBlockRow{Name: b.Name, Pct: bp, Entered: be, Converted: bc, Status: conversionStatus(bp)})
		}
		rows = append(rows, CascadeDistrictRow{ID: d.ID, Name: d.Name, Pct: pct, Entered: entered, Converted: converted, Status: conversionStatus(pct), Blocks: blocks})
	}
	return rows
}

// ---------------------------------------------------------------------------
// Trend view (prototype: trCfg(), trDates(), trSeries())
// ---------------------------------------------------------------------------

const (
	AllDivisions = "All divisions"
	AllDistricts = "All districts"
	AllBlocks    = "All taluks"
	AllSectors   = "All sectors"
)

type TrendGeo struct {
	Division, District, Block, Sector string
}

func DefaultTrendGeo() TrendGeo {
	return TrendGeo{AllDivisions, AllDistricts, AllBlocks, AllSectors}
}

// Scale is how much a geography filter shrinks state-level volumes.
func (g TrendGeo) Scale() float64 {
	f := 1.0
	if g.Division != AllDivisions {
		f *= 0.24
	}
	if g.District != AllDistricts {
		f *= 0.2
	}
	if g.Block != AllBlocks {
		f *= 0.21
	}
	if g.Sector != AllSectors {
		f *= 0.19
	}
	return f
}

// TrendCfg is the resolved sampling of a time range.
type TrendCfg struct {
	Key  string
	N    int
	Days int
	Step int // days between points for custom ranges
	From int // custom: days from AsOf back to the start (unused otherwise)
}

func TrendSeries(program string, m TrendMeta, cfg TrendCfg, g TrendGeo) []float64 {
	seed := int64(cfg.N*7919 + cfg.Days*31)
	s := utf16.Encode([]rune(g.Sector + g.Block + g.District + m.Key + program))
	for i, c := range s {
		seed += int64(c) * int64(i+3)
	}
	r := NewRng(seed)
	target := m.Base * (float64(cfg.Days) / float64(cfg.N)) * g.Scale()
	v := target * 0.72
	out := make([]float64, cfg.N)
	for i := 0; i < cfg.N; i++ {
		v += (target-v)*0.14 + (r.Next()-0.5)*target*m.Vol + target*0.011
		out[i] = math.Max(target*0.18, v)
	}
	return out
}
