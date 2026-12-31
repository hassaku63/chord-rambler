package query_test

import (
	"errors"
	"fmt"
	"strings"
	"testing"

	"github.com/hassaku63/chord-rambler/backend/internal/catalog"
	"github.com/hassaku63/chord-rambler/backend/internal/material"
	"github.com/hassaku63/chord-rambler/backend/internal/progression"
	"github.com/hassaku63/chord-rambler/backend/internal/query"
	"github.com/hassaku63/chord-rambler/backend/internal/relation"
)

func stocks(t *testing.T) catalog.Stocks {
	t.Helper()
	c, err := catalog.LoadStocks()
	if err != nil {
		t.Fatal(err)
	}
	return c
}

// matches writes the matches as "first-last name", with "*" after the name
// of a variant.
func matches(ms []query.StockMatch) string {
	var out []string
	for _, m := range ms {
		v := ""
		if m.Variant {
			v = "*"
		}
		out = append(out, fmt.Sprintf("%d-%d %s%s", m.First, m.Last, m.Name, v))
	}
	return strings.Join(out, ", ")
}

// withRests is a progression in C of one bar of each chord, "-" for a rest
// and "?" for a slot none is chosen for yet.
func withRests(chords ...string) progression.Progression {
	var slots []progression.Slot
	for _, s := range chords {
		switch s {
		case "-":
			slots = append(slots, slot(progression.NoChord(), 4))
		case "?":
			slots = append(slots, slot(progression.Unchosen(), 4))
		default:
			slots = append(slots, slot(progression.ChordOf(parse(s)), 4))
		}
	}
	return prog(major(note("C")), slots...)
}

// The rules of docs/architecture/theory-conventions.md, 9, in C.
func TestStocksInC(t *testing.T) {
	tests := []struct {
		name   string
		chords []string
		want   string
	}{
		{"doo-wop", []string{"C", "Am", "F", "G"}, "0-3 50s doo-wop"},
		{"doo-wop with ii", []string{"C", "Am", "Dm", "G"}, "0-3 50s doo-wop*"},
		{"doo-wop from IV", []string{"F", "G", "C", "Am"}, "0-3 50s doo-wop*"},
		{"Singer/Songwriter", []string{"Am", "F", "C", "G"}, "0-3 Singer/Songwriter"},
		{"Singer/Songwriter from I", []string{"C", "G", "Am", "F"}, "0-3 Singer/Songwriter*"},
		{"Singer/Songwriter, deceptive", []string{"F", "C", "G", "Am"}, "0-3 Singer/Songwriter*"},
		{"Pachelbel", []string{"C", "G", "Am", "Em", "F", "C", "F", "G"}, "0-7 Pachelbel"},
		{"Pachelbel, the first four", []string{"C", "G", "Am", "Em", "Dm"}, "0-3 Pachelbel*"},
		// The first four only begin a phrase (#403): from the second slot of
		// one, they are not named.
		{"Pachelbel, the first four later", []string{"Dm", "C", "G", "Am", "Em"}, ""},
		{"Pachelbel, the first four in the second phrase", []string{"Dm", "Dm", "Dm", "Dm", "C", "G", "Am", "Em"}, "4-7 Pachelbel*"},
		// Sevenths, tensions and basses are not looked at.
		{"sevenths", []string{"Cmaj7", "Am7", "Fmaj7", "G7"}, "0-3 50s doo-wop"},
		{"tensions", []string{"Cmaj7(9)", "Am7(11)", "Fmaj7(9)", "G7(13)"}, "0-3 50s doo-wop"},
		{"inversions", []string{"C", "G/B", "Am", "Em/G", "F", "C/E", "F", "G"}, "0-7 Pachelbel"},
		// Only diatonic chords with a third count.
		{"a sus chord", []string{"C", "Am", "F", "Gsus4"}, ""},
		{"a sixth chord", []string{"C6", "Am", "F", "G"}, ""},
		{"borrowed", []string{"C", "A♭", "F", "G"}, ""},
		{"a secondary dominant", []string{"C", "A7", "F", "G"}, ""},
		{"another quality", []string{"C", "A", "F", "G"}, ""},
		{"a letter of the key, outside it", []string{"C", "A♭m", "F", "G"}, ""},
		{"a minor-seventh bass", []string{"C/B♭", "Am", "F", "G"}, ""},
		// A rest or a slot not chosen yet breaks a run; a repeated chord is
		// counted as it is.
		{"a rest", []string{"C", "Am", "-", "F", "G"}, ""},
		{"not chosen", []string{"C", "Am", "?", "F", "G"}, ""},
		{"a repeated chord", []string{"C", "C", "Am", "F", "G"}, "1-4 50s doo-wop"},
		{"not a run", []string{"C", "Am", "F", "F", "G"}, ""},
		// From the left, the longest, without overlaps.
		{"twice", []string{"C", "G", "Am", "F", "C", "G", "Am", "F"},
			"0-3 Singer/Songwriter*, 4-7 Singer/Songwriter*"},
		{"the longest", []string{"C", "G", "Am", "Em", "F", "C", "F", "G", "C", "Am", "F", "G"},
			"0-7 Pachelbel, 8-11 50s doo-wop"},
		{"overlapping", []string{"C", "Am", "F", "G", "C", "Am"}, "0-3 50s doo-wop"},
		{"none", []string{"C", "F", "G", "C"}, ""},
		{"empty", nil, ""},
	}
	c := stocks(t)
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := query.Stocks(withRests(tt.chords...), c)
			if err != nil {
				t.Fatal(err)
			}
			if s := matches(got); s != tt.want {
				t.Errorf("%v: %q, want %q", tt.chords, s, tt.want)
			}
		})
	}
}

// The longest match is taken whatever the order of the catalogue.
func TestStocksTakeTheLongest(t *testing.T) {
	const source = `"grounds": "convention", "source": {"url": "https://example.org/", "title": "T", "version": "v"}`
	c, err := catalog.ParseStocks([]byte(`{"stocks": [
		{"name": "short", "sequences": [["I", "V"]], ` + source + `},
		{"name": "long", "sequences": [["I", "V", "vi"]], ` + source + `}
	]}`))
	if err != nil {
		t.Fatal(err)
	}
	got, err := query.Stocks(withRests("C", "G", "Am", "C", "G"), c)
	if err != nil {
		t.Fatal(err)
	}
	if s := matches(got); s != "0-2 long, 3-4 short" {
		t.Errorf("%q, want the long one first", s)
	}
}

// Each match carries the source and the basis of its entry.
func TestStocksCarryTheSource(t *testing.T) {
	got, err := query.Stocks(withRests("C", "Am", "F", "G"), stocks(t))
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 {
		t.Fatalf("%d matches, want 1", len(got))
	}
	m := got[0]
	if m.Basis != query.Convention || m.Source.URL != "https://openmusictheory.github.io/popRockHarmony-dooWop.html" ||
		m.Source.Title != `Open Music Theory, The "50s doo-wop" progression` || m.Source.Version == "" || m.Variant {
		t.Errorf("%+v", m)
	}
}

// The Pachelbel progression with sevenths is found in each of the twelve
// major keys.
func TestStocksInMajorKeys(t *testing.T) {
	seventh := map[int]string{1: "M3 P5 M7", 2: "m3 P5 m7", 3: "m3 P5 m7", 4: "M3 P5 M7", 5: "M3 P5 m7", 6: "m3 P5 m7"}
	c := stocks(t)
	for _, tonic := range []string{"C", "G", "D", "A", "E", "B", "F♯", "D♭", "A♭", "E♭", "B♭", "F"} {
		key := major(note(tonic))
		var slots []progression.Slot
		for _, degree := range []int{1, 5, 6, 3, 4, 1, 4, 5} {
			ch, err := material.NewChord(key.Notes()[degree-1], ivs(seventh[degree])...)
			if err != nil {
				t.Fatal(err)
			}
			slots = append(slots, slot(progression.ChordOf(ch), 4))
		}
		got, err := query.Stocks(prog(key, slots...), c)
		if err != nil {
			t.Fatal(err)
		}
		if s := matches(got); s != "0-7 Pachelbel" {
			t.Errorf("%s: %q, want the Pachelbel progression", tonic, s)
		}
	}
}

func TestStocksOtherThanMajor(t *testing.T) {
	key, err := material.NewScale(note("C"), material.Aeolian)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := query.Stocks(prog(key, slot(progression.ChordOf(parse("Am")), 4)), stocks(t)); !errors.Is(err, relation.ErrNotMajor) {
		t.Errorf("err = %v, want ErrNotMajor", err)
	}
}
