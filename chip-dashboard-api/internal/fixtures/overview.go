package fixtures

// Static State Overview content that the prototype hard-codes in its markup
// (not in its data constants). Kept here so the UI holds no copy.

type Hero struct {
	Summary     string  `json:"summary"`
	RecordsDay  int     `json:"recordsToday"`
	ASHAsActive int     `json:"ashasActive"`
	SyncHealth  float64 `json:"syncHealth"`
	OpenActions int     `json:"openActions"`
	SyncedAgo   string  `json:"syncedAgo"`
}

type Insight struct {
	Text string `json:"text"`
	Tone string `json:"tone"` // good | info | bad
}

type AttentionItem struct {
	Title    string `json:"title"`
	Meta     string `json:"meta"`
	Severity string `json:"severity"` // critical | warning | info
}

type ActivityItem struct {
	Title string `json:"title"`
	Meta  string `json:"meta"`
	Kind  string `json:"kind"` // user | survey | immunization | report | facility
}

var OverviewHero = Hero{
	Summary:     "State coverage is tracking above plan. Three districts have slipped below the ANC4+ floor and need a review before the weekly Secretary briefing.",
	RecordsDay:  24817,
	ASHAsActive: 11492,
	SyncHealth:  99.2,
	OpenActions: 14,
	SyncedAgo:   "2 min ago",
}

var QuickActions = []string{"Add Survey", "Register Beneficiary", "Assign Task", "Generate Report", "Create Campaign", "Export Data"}

var InsightsGeneratedAt = "06:40 IST"

var Insights = []Insight{
	{"Full immunization coverage rose 8.2 pp year-on-year, led by Udupi and Dakshina Kannada.", "good"},
	{"Maternal mortality fell in 5 districts after the HRP escalation protocol went live.", "good"},
	{"3 districts — Yadgir, Raichur, Kalaburagi — are more than 12 pp below the ANC4+ floor.", "bad"},
	{"High-risk pregnancy registrations are up 6% week-on-week; screening capacity is the likely driver.", "info"},
}

var RecommendedActions = []string{
	"Schedule ANC camps in 3 flagged districts",
	"Reassign 42 pending HRP follow-ups",
	"Export Secretary briefing pack",
}

var Attention = []AttentionItem{
	{"4 critical alerts — severe anaemia in ANC cohort", "Kalaburagi, Yadgir · 22 min ago", "critical"},
	{"9 monthly reports delayed past due date", "7 blocks across 3 districts", "warning"},
	{"128 incentive claims awaiting your approval", "₹4.82L total · AAM Q4 cycle", "warning"},
	{"Measles–Rubella round begins in 6 days", "Microplans pending from 4 districts", "info"},
}

var RecentActivity = []ActivityItem{
	{"ASHA Lakshmi B. onboarded at PHC Hunsur", "EMP-KA-20234 · 4 min ago", "user"},
	{"Digital Health Survey completed — 412 households", "Belagavi · Athani block · 18 min ago", "survey"},
	{"Immunization register updated for 86 children", "Sub Center Kadur · 41 min ago", "immunization"},
	{"Master Report submitted by DHO Mysuru", "Q1 FY 2026–27 · 1 hr ago", "report"},
	{"Health facility HWC Bidadi onboarded", "Ramanagara · 2 hr ago", "facility"},
}
