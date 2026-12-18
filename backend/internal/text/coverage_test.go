package text_test

import (
	"testing"

	"github.com/hassaku63/chord-rambler/backend/internal/material"
	"github.com/hassaku63/chord-rambler/backend/internal/notation"
	"github.com/hassaku63/chord-rambler/backend/internal/query"
	"github.com/hassaku63/chord-rambler/backend/internal/text"
)

// In each of the twelve major keys, every candidate for the slot after the
// last has a mechanism of at least one sentence, and every sentence of it ends
// as its basis allows and says no forbidden word. The progressions are empty,
// one bar of each candidate, and the same bar after I and IV, so that the
// candidate ends a full phrase.
func TestEveryCandidateHasAMechanism(t *testing.T) {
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
			for _, g := range candidatesOf(t, progressionOf(t, key, chords...)) {
				for _, c := range g.Candidates {
					ss := text.Mechanism(c)
					if len(ss) == 0 {
						t.Errorf("%s major, after %v: %v has no mechanism", tonic, names(t, chords), c.Position)
					}
					for _, s := range ss {
						for _, p := range checkSentence(s) {
							t.Errorf("%s major, after %v: %q: %s", tonic, names(t, chords), s.Text, p)
						}
					}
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
