package query

import (
	"fmt"
	"slices"

	"github.com/hassaku63/chord-rambler/backend/internal/catalog"
	"github.com/hassaku63/chord-rambler/backend/internal/material"
	"github.com/hassaku63/chord-rambler/backend/internal/progression"
	"github.com/hassaku63/chord-rambler/backend/internal/reading"
	"github.com/hassaku63/chord-rambler/backend/internal/relation"
)

// StockMatch is a run of slots whose chords match a stock progression of the
// catalogue (docs/architecture/theory-conventions.md, 9).
type StockMatch struct {
	// First and Last are the indexes of the first and the last slot of the
	// run, as relation.Places numbers them.
	First, Last int
	Name        string
	// Variant reports whether the run matches a variant the source writes
	// out, not the progression itself.
	Variant bool
	Source  catalog.Source
	Basis   Basis
}

// Stocks finds the stock progressions of the catalogue in the progression
// (theory-conventions, 9). A slot matches a step when its chord is read as
// diatonic, is a triad with a third or a seventh chord (reading.Tertian), and
// is on the degree of the step with its kind of triad; sevenths and tensions
// are not looked at, nor the bass, but a bass a minor seventh above the root,
// which keeps a chord from being diatonic (C/B♭ in C). A run is of consecutive slots, across phrases;
// a slot with no chord, or none chosen yet, breaks it. The slots are looked
// at from the left: the longest match that starts at a slot is taken, and the
// search goes on after it, so the matches never overlap. A sequence for the
// start of a phrase matches only from the first slot of a phrase. Two
// matches as long cannot start at one slot: no sequence is in the catalogue
// twice.
//
// It fails for a key other than Ionian (relation.ErrNotMajor).
func Stocks(p progression.Progression, c catalog.Stocks) ([]StockMatch, error) {
	steps, err := stepsOf(p)
	if err != nil {
		return nil, err
	}
	places := relation.Places(p)
	var out []StockMatch
	for i := 0; i < len(steps); {
		m, ok := longestAt(steps, i, places[i].IndexInPhrase == 1, c)
		if !ok {
			i++
			continue
		}
		out = append(out, m)
		i = m.Last + 1
	}
	return out, nil
}

// stepsOf returns the step of every slot, the zero Step for a slot that
// matches none.
func stepsOf(p progression.Progression) ([]catalog.Step, error) {
	key := p.Key()
	if key.Mode() != material.Ionian {
		return nil, fmt.Errorf("stocks in %s %s: %w", key.Tonic(), key.Mode(), relation.ErrNotMajor)
	}
	slots := p.Slots()
	out := make([]catalog.Step, len(slots))
	for i, s := range slots {
		ch, ok := s.Content().Chord()
		if !ok || !reading.Tertian(ch) {
			continue
		}
		r, err := reading.ReadChord(ch, key)
		if err != nil {
			return nil, fmt.Errorf("stocks: %w", err)
		}
		if r.Main.Kind != reading.Diatonic {
			continue
		}
		pos, err := relation.PositionOf(ch, key)
		if err != nil {
			// Not reached: the key is Ionian and the root of a diatonic chord
			// is a note of its scale.
			panic(err)
		}
		out[i] = catalog.Step{Degree: pos.Degree(), Triad: ch.Triad()}
	}
	return out, nil
}

// longestAt returns the longest match of the catalogue that starts at slot i,
// which is the first slot of a phrase when phraseStart is true.
func longestAt(steps []catalog.Step, i int, phraseStart bool, c catalog.Stocks) (StockMatch, bool) {
	var best StockMatch
	found := false
	for _, e := range c.Entries() {
		for n, seq := range e.Sequences {
			end := i + len(seq.Steps)
			if (seq.PhraseStart && !phraseStart) || end > len(steps) || !slices.Equal(steps[i:end], seq.Steps) {
				continue
			}
			if found && end-1 < best.Last {
				continue
			}
			best = StockMatch{
				First: i, Last: end - 1, Name: e.Name, Variant: n > 0,
				Source: e.Source, Basis: basisOfGrounds(e.Grounds),
			}
			found = true
		}
	}
	return best, found
}
