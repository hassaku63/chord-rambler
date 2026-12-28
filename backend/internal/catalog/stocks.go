package catalog

import (
	_ "embed" // the catalogue is embedded in the binary
	"fmt"
	"strings"

	"github.com/hassaku63/chord-rambler/backend/internal/material"
)

// Step is one chord of a stock progression: a degree of the major key and
// the kind of triad on it (docs/architecture/theory-conventions.md, 9).
type Step struct {
	Degree int
	Triad  material.Triad
}

// Sequence is a run of steps a stock progression is given to.
type Sequence struct {
	Steps []Step
	// PhraseStart reports whether the run is named only when it starts at
	// the first slot of a phrase: the source gives it as a way to begin one
	// (the owner's call on #403).
	PhraseStart bool
}

// StockEntry is one entry of the catalogue of stock progressions: a name, the
// sequences it is given to, and the source that names it. The first sequence
// is the progression itself; the others are the variants the source writes
// out, those for the start of a phrase last (theory-conventions, 9).
type StockEntry struct {
	Name      string
	Sequences []Sequence
	Grounds   Grounds
	// Source has no style: the name is said without one. Its version is the
	// commit of the source that was read.
	Source Source
}

// Stocks is the catalogue of stock progressions. Its zero value holds no
// entries.
type Stocks struct {
	entries []StockEntry
}

// Entries returns a copy of the entries, in the order of the catalogue.
func (c Stocks) Entries() []StockEntry {
	out := make([]StockEntry, len(c.entries))
	for i, e := range c.entries {
		e.Sequences = make([]Sequence, len(e.Sequences))
		for j, s := range c.entries[i].Sequences {
			e.Sequences[j] = Sequence{Steps: append([]Step(nil), s.Steps...), PhraseStart: s.PhraseStart}
		}
		out[i] = e
	}
	return out
}

//go:embed stocks.json
var stocksJSON []byte

// LoadStocks parses and checks the catalogue embedded in the binary.
func LoadStocks() (Stocks, error) {
	return ParseStocks(stocksJSON)
}

// stepWords are the numerals a sequence is written in: the triads of the
// major scale, in this catalogue's notation (lower case for minor).
var stepWords = map[string]Step{
	"I":    {1, material.TriadMajor},
	"ii":   {2, material.TriadMinor},
	"iii":  {3, material.TriadMinor},
	"IV":   {4, material.TriadMajor},
	"V":    {5, material.TriadMajor},
	"vi":   {6, material.TriadMinor},
	"vii°": {7, material.TriadDiminished},
}

type stocksDoc struct {
	Stocks []struct {
		Name      string     `json:"name"`
		Sequences [][]string `json:"sequences"`
		Openings  [][]string `json:"openings"`
		Grounds   string     `json:"grounds"`
		Source    *struct {
			URL     string `json:"url"`
			Title   string `json:"title"`
			Version string `json:"version"`
		} `json:"source"`
	} `json:"stocks"`
}

// stocksNames are the names of the members of the document.
var stocksNames = []string{"stocks", "name", "sequences", "openings", "grounds", "source", "url", "title", "version"}

// ParseStocks parses a catalogue of stock progressions and checks it: every
// entry has a name no other entry has, at least one sequence, each of at
// least two numerals of the triads of the major scale and found in no other
// place of the catalogue (so that a run is given one name only), the grounds
// convention, and a source with an address, a title and a version. Names of
// members are matched exactly. Every error wraps ErrInvalid, and only
// ErrInvalid.
func ParseStocks(data []byte) (Stocks, error) {
	out, err := parseStocks(data)
	if err != nil {
		return Stocks{}, fmt.Errorf("%w: stocks: %v", ErrInvalid, err)
	}
	return out, nil
}

func parseStocks(data []byte) (Stocks, error) {
	var doc stocksDoc
	if err := decodeStrict(data, &doc, stocksNames...); err != nil {
		return Stocks{}, err
	}
	seen := map[string]bool{}
	sequenceOf := map[string]string{} // the name that has each sequence
	var out Stocks
	for n, e := range doc.Stocks {
		if strings.TrimSpace(e.Name) == "" {
			return Stocks{}, fmt.Errorf("entry %d: no name", n)
		}
		if seen[e.Name] {
			return Stocks{}, fmt.Errorf("entry %d: the name %q appears twice", n, e.Name)
		}
		seen[e.Name] = true
		if len(e.Sequences) == 0 {
			return Stocks{}, fmt.Errorf("entry %d: no sequence", n)
		}
		sequences, err := parseSequences(e.Name, e.Sequences, false, sequenceOf)
		if err != nil {
			return Stocks{}, fmt.Errorf("entry %d: %w", n, err)
		}
		openings, err := parseSequences(e.Name, e.Openings, true, sequenceOf)
		if err != nil {
			return Stocks{}, fmt.Errorf("entry %d, openings: %w", n, err)
		}
		sequences = append(sequences, openings...)
		if e.Grounds != "convention" {
			return Stocks{}, fmt.Errorf("entry %d: unknown grounds %q", n, e.Grounds)
		}
		s := e.Source
		if s == nil || strings.TrimSpace(s.URL) == "" || strings.TrimSpace(s.Title) == "" || strings.TrimSpace(s.Version) == "" {
			return Stocks{}, fmt.Errorf("entry %d: the source needs a url, a title and a version", n)
		}
		out.entries = append(out.entries, StockEntry{
			Name: e.Name, Sequences: sequences, Grounds: Convention,
			Source: Source{URL: s.URL, Title: s.Title, Version: s.Version},
		})
	}
	return out, nil
}

// parseSequences parses sequences of the entry named name, and records each
// in sequenceOf, refusing one found in the catalogue already.
func parseSequences(name string, words [][]string, phraseStart bool, sequenceOf map[string]string) ([]Sequence, error) {
	out := make([]Sequence, len(words))
	for i, w := range words {
		steps, err := parseSequence(w)
		if err != nil {
			return nil, fmt.Errorf("sequence %d: %w", i, err)
		}
		k := strings.Join(w, " ")
		if other, ok := sequenceOf[k]; ok {
			return nil, fmt.Errorf("the sequence %s is %q's already", k, other)
		}
		sequenceOf[k] = name
		out[i] = Sequence{Steps: steps, PhraseStart: phraseStart}
	}
	return out, nil
}

func parseSequence(words []string) ([]Step, error) {
	if len(words) < 2 {
		return nil, fmt.Errorf("a sequence needs at least two chords, not %d", len(words))
	}
	steps := make([]Step, len(words))
	for i, w := range words {
		s, ok := stepWords[w]
		if !ok {
			return nil, fmt.Errorf("unknown numeral %q", w)
		}
		steps[i] = s
	}
	return steps, nil
}
