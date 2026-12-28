package text_test

import (
	"fmt"
	"testing"

	"github.com/hassaku63/chord-rambler/backend/internal/material"
	"github.com/hassaku63/chord-rambler/backend/internal/notation"
	"github.com/hassaku63/chord-rambler/backend/internal/query"
	"github.com/hassaku63/chord-rambler/backend/internal/text"
)

// In each of the twelve major keys, every candidate for the slot after the
// last has a mechanism of at least one sentence, and every sentence of it ends
// as its basis allows and says no forbidden word.
func TestEveryCandidateHasAMechanism(t *testing.T) {
	forEveryCandidate(t, func(at string, c query.Candidate) {
		ss := text.Mechanism(c)
		if len(ss) == 0 {
			t.Errorf("%s: %v has no mechanism", at, c.Position)
		}
		for _, s := range ss {
			for _, p := range checkSentence(s) {
				t.Errorf("%s: %q: %s", at, s.Text, p)
			}
		}
	})
}

// forEveryCandidate calls f with each candidate for the slot after the last,
// in each of the twelve major keys, and where it is (the key and the chords
// before). The progressions are empty, one bar of each candidate, and the same
// bar after I and IV, so that the candidate ends a full phrase.
func forEveryCandidate(t *testing.T, f func(at string, c query.Candidate)) {
	t.Helper()
	for _, tonic := range tonics {
		key := major(t, tonic)
		first := candidatesOf(t, progressionOf(t, key))
		tonicChord, sub := chordOf(t, first, "I"), chordOf(t, first, "IV")
		inputs := [][]material.Chord{nil}
		for _, g := range first {
			for _, c := range g.Candidates {
				inputs = append(inputs, []material.Chord{c.Chord}, []material.Chord{tonicChord, sub, c.Chord})
			}
		}
		for _, chords := range inputs {
			at := fmt.Sprintf("%s major, after %v", tonic, names(t, chords))
			for _, g := range candidatesOf(t, progressionOf(t, key, chords...)) {
				for _, c := range g.Candidates {
					f(at, c)
				}
			}
		}
	}
}

func chordOf(t *testing.T, groups []query.CandidateGroup, numeral string) material.Chord {
	t.Helper()
	return find(t, groups, numeral).Chord
}

func names(t *testing.T, chords []material.Chord) []string {
	t.Helper()
	out := make([]string, 0, len(chords))
	for _, c := range chords {
		s, err := notation.FormatChord(c)
		if err != nil {
			t.Fatal(err)
		}
		out = append(out, s)
	}
	return out
}

// In each of the twelve major keys, every variation of every candidate has a
// mechanism of at least one sentence (its kind, or its members when it is read
// as facts only), and every sentence of it ends as its basis allows.
func TestEveryVariationHasAMechanism(t *testing.T) {
	for _, tonic := range tonics {
		key := major(t, tonic)
		for _, g := range candidatesOf(t, progressionOf(t, key)) {
			for _, c := range g.Candidates {
				vs, err := query.Variations(c.Chord, key)
				if err != nil {
					t.Fatal(err)
				}
				for _, v := range vs {
					ss := text.ChordMechanism(text.ChordLabels{
						Chord: v.Chord, Members: v.Members, Reading: v.Reading, Cautions: v.Cautions, OutOfKey: v.OutOfKey,
					})
					at := fmt.Sprintf("%s major, %v", tonic, names(t, []material.Chord{v.Chord}))
					if len(ss) == 0 {
						t.Errorf("%s has no mechanism", at)
					}
					for _, s := range ss {
						for _, p := range checkSentence(s) {
							t.Errorf("%s: %q: %s", at, s.Text, p)
						}
					}
				}
			}
		}
	}
}
