package catalog_test

import (
	"errors"
	"strings"
	"testing"

	"github.com/hassaku63/chord-rambler/backend/internal/catalog"
	"github.com/hassaku63/chord-rambler/backend/internal/material"
)

// numerals writes the steps back in the notation of the catalogue.
func numerals(steps []catalog.Step) string {
	upper := []string{"", "I", "II", "III", "IV", "V", "VI", "VII"}
	var out []string
	for _, s := range steps {
		n := upper[s.Degree]
		if s.Triad == material.TriadMinor || s.Triad == material.TriadDiminished {
			n = strings.ToLower(n)
		}
		if s.Triad == material.TriadDiminished {
			n += "°"
		}
		out = append(out, n)
	}
	return strings.Join(out, " ")
}

// The embedded catalogue holds the three stock progressions of
// docs/architecture/theory-conventions.md, 9, each with the variants its
// source writes out and that source (Open Music Theory 1st edition, read at
// commit a907aa0, written in full).
func TestEmbeddedStocks(t *testing.T) {
	c, err := catalog.LoadStocks()
	if err != nil {
		t.Fatal(err)
	}
	const site = "https://openmusictheory.github.io/"
	want := []struct {
		name, url, title string
		sequences        []string
	}{
		{"50s doo-wop", site + "popRockHarmony-dooWop.html", `Open Music Theory, The "50s doo-wop" progression`,
			[]string{"I vi IV V", "I vi ii V", "IV V I vi"}},
		{"Singer/Songwriter", site + "popRockHarmony-sscp.html", "Open Music Theory, The Singer/Songwriter chord progression",
			[]string{"vi IV I V", "I V vi IV", "IV I V vi"}},
		{"Pachelbel", site + "popRockHarmony-pachelbel.html", "Open Music Theory, The Pachelbel progression",
			[]string{"I V vi iii IV I IV V", "I V vi iii (phrase start)"}},
	}
	got := c.Entries()
	if len(got) != len(want) {
		t.Fatalf("%d entries, want %d", len(got), len(want))
	}
	for i, w := range want {
		e := got[i]
		if e.Name != w.name || e.Grounds != catalog.Convention {
			t.Errorf("entry %d: %q (%v), want %q (Convention)", i, e.Name, e.Grounds, w.name)
		}
		if e.Source.URL != w.url || e.Source.Title != w.title || e.Source.Version != "a907aa015f7ec54b925ddb070d2d36aecd0dc705" {
			t.Errorf("%s: source %+v", w.name, e.Source)
		}
		var seqs []string
		for _, s := range e.Sequences {
			w := numerals(s.Steps)
			if s.PhraseStart {
				w += " (phrase start)"
			}
			seqs = append(seqs, w)
		}
		if strings.Join(seqs, ", ") != strings.Join(w.sequences, ", ") {
			t.Errorf("%s: %q, want %q", w.name, seqs, w.sequences)
		}
	}
}

func TestEntriesOfTheZeroValue(t *testing.T) {
	if got := (catalog.Stocks{}).Entries(); len(got) != 0 {
		t.Errorf("got %v", got)
	}
}

func TestParseStocksRefuses(t *testing.T) {
	const source = `"source": {"url": "https://example.org/", "title": "T", "version": "a907aa0"}`
	entry := func(fields string) string { return `{"stocks": [` + fields + `]}` }
	ok := `{"name": "N", "sequences": [["I", "V"]], "grounds": "convention", ` + source + `}`
	if _, err := catalog.ParseStocks([]byte(entry(ok))); err != nil {
		t.Fatalf("a good entry: %v", err)
	}
	tests := map[string]string{
		"no name":          `{"name": " ", "sequences": [["I", "V"]], "grounds": "convention", ` + source + `}`,
		"no sequence":      `{"name": "N", "sequences": [], "grounds": "convention", ` + source + `}`,
		"one chord":        `{"name": "N", "sequences": [["I"]], "grounds": "convention", ` + source + `}`,
		"not of the scale": `{"name": "N", "sequences": [["I", "♭VII"]], "grounds": "convention", ` + source + `}`,
		"wrong case":       `{"name": "N", "sequences": [["I", "VI"]], "grounds": "convention", ` + source + `}`,
		"a seventh":        `{"name": "N", "sequences": [["I", "V7"]], "grounds": "convention", ` + source + `}`,
		"other grounds":    `{"name": "N", "sequences": [["I", "V"]], "grounds": "association", ` + source + `}`,
		"no source":        `{"name": "N", "sequences": [["I", "V"]], "grounds": "convention"}`,
		"no title":         `{"name": "N", "sequences": [["I", "V"]], "grounds": "convention", "source": {"url": "https://example.org/", "version": "v"}}`,
		"no version":       `{"name": "N", "sequences": [["I", "V"]], "grounds": "convention", "source": {"url": "https://example.org/", "title": "T"}}`,
		"a style":          `{"name": "N", "sequences": [["I", "V"]], "grounds": "convention", "source": {"url": "https://example.org/", "title": "T", "version": "v", "style": "classical"}}`,
		"unknown name":     `{"name": "N", "sequences": [["I", "V"]], "grounds": "convention", "mood": "x", ` + source + `}`,
		"twice":            ok + ", " + ok,
		"an opening twice": `{"name": "N", "sequences": [["I", "V"]], "openings": [["I", "V"]], "grounds": "convention", ` + source + `}`,
		"only openings":    `{"name": "N", "sequences": [], "openings": [["I", "V"]], "grounds": "convention", ` + source + `}`,
		"a sequence twice": ok + `, {"name": "M", "sequences": [["I", "V"]], "grounds": "convention", ` + source + `}`,
		"no url":           `{"name": "N", "sequences": [["I", "V"]], "grounds": "convention", "source": {"url": " ", "title": "T", "version": "v"}}`,
	}
	for name, fields := range tests {
		_, err := catalog.ParseStocks([]byte(entry(fields)))
		if !errors.Is(err, catalog.ErrInvalid) {
			t.Errorf("%s: err = %v, want ErrInvalid", name, err)
		}
	}
}
