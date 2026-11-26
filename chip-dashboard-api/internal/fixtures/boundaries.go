package fixtures

import (
	"embed"
	"encoding/json"
	"fmt"
)

// District boundaries, built by tools/boundaries/build.py from DataMeet's
// Census 2011 shapefile (CC BY 2.5 India — the attribution travels with the
// data and the UI shows it under every map).
//
//go:embed data/boundaries/*.json
var boundariesFS embed.FS

type boundaryFile struct {
	State       string `json:"state"`
	Attribution string `json:"attribution"`
	Districts   []struct {
		Name  string         `json:"name"`
		Rings [][][2]float64 `json:"rings"`
	} `json:"districts"`
}

// Boundaries returns the pre-built boundary JSON for a state key.
func Boundaries(stateKey string) ([]byte, error) {
	return boundariesFS.ReadFile("data/boundaries/" + stateKey + ".json")
}

// checkBoundaries makes sure every state has a well-formed boundary file
// that covers the districts the dashboard reports on.
func (d *Data) checkBoundaries() error {
	for _, key := range d.StateList {
		raw, err := Boundaries(key)
		if err != nil {
			return fmt.Errorf("fixtures: boundaries for %q: %w", key, err)
		}
		var b boundaryFile
		if err := json.Unmarshal(raw, &b); err != nil {
			return fmt.Errorf("fixtures: boundaries for %q: %w", key, err)
		}
		if b.Attribution == "" || len(b.Districts) == 0 {
			return fmt.Errorf("fixtures: boundaries for %q missing attribution or districts", key)
		}
		for _, dist := range b.Districts {
			if len(dist.Rings) == 0 {
				return fmt.Errorf("fixtures: boundary %q/%q has no rings", key, dist.Name)
			}
		}
	}
	return nil
}
