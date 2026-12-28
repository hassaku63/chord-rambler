package catalog_test

import (
	"errors"
	"strings"
	"testing"

	"github.com/hassaku63/chord-rambler/backend/internal/catalog"
	"github.com/hassaku63/chord-rambler/backend/internal/reading"
)

// The embedded catalogue links the three cadences the owner chose (#388) to
// an impression in classical music, each with its source; no other cadence
// has one.
func TestEmbeddedAssociations(t *testing.T) {
	c, err := catalog.LoadAssociations()
	if err != nil {
		t.Fatal(err)
	}
	want := map[reading.Cadence]string{
		reading.AuthenticCadence: "終わったと",
		reading.HalfCadence:      "まだ終わっていないと",
		reading.PlagalCadence:    "厳かで宗教的に",
	}
	for _, cadence := range []reading.Cadence{
		reading.NoCadence, reading.AuthenticCadence, reading.HalfCadence, reading.PlagalCadence, reading.DeceptiveCadence,
	} {
		got := c.ForCadence(cadence)
		impression, ok := want[cadence]
		if !ok {
			if len(got) != 0 {
				t.Errorf("%v: %v, want none", cadence, got)
			}
			continue
		}
		if len(got) != 1 {
			t.Fatalf("%v: %d entries, want 1", cadence, len(got))
		}
		e := got[0]
		if e.Impression != impression || e.Grounds != catalog.Association || e.Source.Style != catalog.Classical {
			t.Errorf("%v: %+v", cadence, e)
		}
		if !strings.HasPrefix(e.Source.URL, "https://") || e.Source.Title == "" || e.Source.Version == "" {
			t.Errorf("%v: source %+v", cadence, e.Source)
		}
	}
}

func TestForCadenceInTheZeroValue(t *testing.T) {
	if got := (catalog.Associations{}).ForCadence(reading.AuthenticCadence); len(got) != 0 {
		t.Errorf("got %v", got)
	}
}

func TestParseAssociationsRefuses(t *testing.T) {
	const source = `"source": {"url": "https://example.org/", "title": "T", "version": "2026-12-28", "style": "classical"}`
	entry := func(fields string) string { return `{"associations": [` + fields + `]}` }
	ok := `{"means": {"cadence": "half"}, "impression": "x", "grounds": "association", ` + source + `}`
	if _, err := catalog.ParseAssociations([]byte(entry(ok))); err != nil {
		t.Fatalf("a good entry: %v", err)
	}
	tests := map[string]string{
		"no source":       `{"means": {"cadence": "half"}, "impression": "x", "grounds": "association"}`,
		"no title":        `{"means": {"cadence": "half"}, "impression": "x", "grounds": "association", "source": {"url": "https://example.org/", "version": "v", "style": "classical"}}`,
		"no style":        `{"means": {"cadence": "half"}, "impression": "x", "grounds": "association", "source": {"url": "https://example.org/", "title": "T", "version": "v"}}`,
		"unknown cadence": `{"means": {"cadence": "picardy"}, "impression": "x", "grounds": "association", ` + source + `}`,
		"no means":        `{"impression": "x", "grounds": "association", ` + source + `}`,
		"no impression":   `{"means": {"cadence": "half"}, "impression": " ", "grounds": "association", ` + source + `}`,
		"other grounds":   `{"means": {"cadence": "half"}, "impression": "x", "grounds": "convention", ` + source + `}`,
		"unknown name":    `{"means": {"cadence": "half", "chord": "G"}, "impression": "x", "grounds": "association", ` + source + `}`,
		"twice":           ok + ", " + ok,
	}
	for name, fields := range tests {
		_, err := catalog.ParseAssociations([]byte(entry(fields)))
		if !errors.Is(err, catalog.ErrInvalid) {
			t.Errorf("%s: err = %v, want ErrInvalid", name, err)
		}
	}
}
