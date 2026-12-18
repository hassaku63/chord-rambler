package query_test

import (
	"strings"
	"testing"

	"github.com/hassaku63/chord-rambler/backend/internal/notation"
	"github.com/hassaku63/chord-rambler/backend/internal/progression"
	"github.com/hassaku63/chord-rambler/backend/internal/query"
)

// branchesAfter returns the branches for a progression in C of one bar of
// each chord, with a next slot of beats.
func branchesAfter(t *testing.T, beats int, chords ...string) []query.Branch {
	t.Helper()
	p := after(chords...)
	groups := candidates(t, p, beats)
	got, err := query.Branches(p, groups)
	if err != nil {
		t.Fatalf("Branches: %v", err)
	}
	return got
}

func branchNames(t *testing.T, bs []query.Branch) string {
	t.Helper()
	var out []string
	for _, b := range bs {
		name, err := notation.FormatChord(b.Candidate.Chord)
		if err != nil {
			t.Fatalf("FormatChord: %v", err)
		}
		out = append(out, name)
	}
	return strings.Join(out, " ")
}

func branchSeats(bs []query.Branch) string {
	var out []string
	for _, b := range bs {
		out = append(out, b.Seat.String())
	}
	return strings.Join(out, " ")
}

// The examples of #203 (the owner's call A1·B1): the branches after these
// progressions, as chord names in C (or G when the key is G).
func TestBranchesExamples(t *testing.T) {
	tests := []struct {
		name  string
		p     progression.Progression
		beats int
		want  string
		seats string
	}{
		{"after C", after("C"), 4, "Dm Em G A E♭", "Subdominant Tonic Dominant SecondaryDominant Borrowed"},
		{"after C F", after("C", "F"), 4, "G C Dm D E♭", "Dominant Tonic Subdominant SecondaryDominant Borrowed"},
		{"after C F G7 (phrase end)", after("C", "F", "G7"), 4, "C Dm Bdim A E♭", "Tonic Subdominant Dominant SecondaryDominant Borrowed"},
		{"after C E7", after("C", "E7"), 4, "Dm G Am A E♭", "Subdominant Dominant Tonic SecondaryDominant Borrowed"},
		{"empty", after(), 4, "C Dm G A E♭", "Tonic Subdominant Dominant SecondaryDominant Borrowed"},
		{"G major after G C", prog(major(note("G")), slot(progression.ChordOf(parse("G")), 4), slot(progression.ChordOf(parse("C")), 4)), 4,
			"D G Am A B♭", "Dominant Tonic Subdominant SecondaryDominant Borrowed"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			groups := candidates(t, tt.p, tt.beats)
			got, err := query.Branches(tt.p, groups)
			if err != nil {
				t.Fatalf("Branches: %v", err)
			}
			if names := branchNames(t, got); names != tt.want {
				t.Errorf("chords = %q; want %q", names, tt.want)
			}
			if seats := branchSeats(got); seats != tt.seats {
				t.Errorf("seats = %q; want %q", seats, tt.seats)
			}
			for i, b := range got {
				if b.Index != i+1 {
					t.Errorf("branch %d: Index = %d; want %d", i, b.Index, i+1)
				}
			}
		})
	}
}

// A sus last chord has no list of variations, so nothing is excluded: the
// branches after Gsus4 match those of an empty progression (degree order).
func TestBranchesAfterSusExcludeNothing(t *testing.T) {
	got := branchesAfter(t, 4, "Gsus4")
	if names := branchNames(t, got); names != "C Dm G A E♭" {
		t.Errorf("branches after Gsus4 = %q; want %q", names, "C Dm G A E♭")
	}
}

// C♭dim has no list of variations either: its dim7 would need a triple flat
// (Variations fails with material.ErrAlterOutOfRange), so nothing is excluded
// and the branches match those of an empty progression.
func TestBranchesAfterUnspellableVariationExcludeNothing(t *testing.T) {
	got := branchesAfter(t, 4, "C♭dim")
	if names := branchNames(t, got); names != "C Dm G A E♭" {
		t.Errorf("branches after C♭dim = %q; want %q", names, "C Dm G A E♭")
	}
}
