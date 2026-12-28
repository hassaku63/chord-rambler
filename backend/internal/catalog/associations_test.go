package catalog_test

import (
	"errors"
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
	const omt = "https://viva.pressbooks.pub/openmusictheory/chapter/intro-to-harmony/"
	const omtTitle = "Open Music Theory v2, Introduction to Harmony, Cadences, and Phrase Endings"
	type entry struct{ impression, url, title string }
	want := map[reading.Cadence]entry{
		reading.AuthenticCadence: {"終わったと", omt, omtTitle},
		reading.HalfCadence:      {"まだ終わっていないと", omt, omtTitle},
		reading.PlagalCadence: {
			"厳かで宗教的に",
			"https://mtosmt.org/issues/mto.11.17.1/mto.11.17.1.temperley.html",
			"David Temperley, The Cadential IV in Rock (Music Theory Online 17.1), note 6",
		},
	}
	for _, cadence := range []reading.Cadence{
		reading.NoCadence, reading.AuthenticCadence, reading.HalfCadence, reading.PlagalCadence, reading.DeceptiveCadence,
	} {
		got := c.ForCadence(cadence)
		w, ok := want[cadence]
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
		if e.Impression != w.impression || e.Grounds != catalog.Association || e.Source.Style != catalog.Classical {
			t.Errorf("%v: %+v", cadence, e)
		}
		// The version of a web page is the date it was read.
		if e.Source.URL != w.url || e.Source.Title != w.title || e.Source.Version != "2026-12-28" {
			t.Errorf("%v: source %+v, want %s, %q, read 2026-12-28", cadence, e.Source, w.url, w.title)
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
	ok := `{"means": {"cadence": "half"}, "impression": "xと", "grounds": "association", ` + source + `}`
	if _, err := catalog.ParseAssociations([]byte(entry(ok))); err != nil {
		t.Fatalf("a good entry: %v", err)
	}
	tests := map[string]string{
		"no source":       `{"means": {"cadence": "half"}, "impression": "xと", "grounds": "association"}`,
		"no title":        `{"means": {"cadence": "half"}, "impression": "xと", "grounds": "association", "source": {"url": "https://example.org/", "version": "v", "style": "classical"}}`,
		"no style":        `{"means": {"cadence": "half"}, "impression": "xと", "grounds": "association", "source": {"url": "https://example.org/", "title": "T", "version": "v"}}`,
		"unknown cadence": `{"means": {"cadence": "picardy"}, "impression": "xと", "grounds": "association", ` + source + `}`,
		"no means":        `{"impression": "xと", "grounds": "association", ` + source + `}`,
		"no impression":   `{"means": {"cadence": "half"}, "impression": " ", "grounds": "association", ` + source + `}`,
		"only a particle": `{"means": {"cadence": "half"}, "impression": "に", "grounds": "association", ` + source + `}`,
		"no particle":     `{"means": {"cadence": "half"}, "impression": "切ない", "grounds": "association", ` + source + `}`,
		"other grounds":   `{"means": {"cadence": "half"}, "impression": "xと", "grounds": "convention", ` + source + `}`,
		"unknown name":    `{"means": {"cadence": "half", "chord": "G"}, "impression": "xと", "grounds": "association", ` + source + `}`,
		"twice":           ok + ", " + ok,
	}
	for name, fields := range tests {
		_, err := catalog.ParseAssociations([]byte(entry(fields)))
		if !errors.Is(err, catalog.ErrInvalid) {
			t.Errorf("%s: err = %v, want ErrInvalid", name, err)
		}
	}
}
