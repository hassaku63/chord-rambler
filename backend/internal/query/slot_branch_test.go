package query_test

import (
	"strings"
	"testing"

	"github.com/hassaku63/chord-rambler/backend/internal/notation"
	"github.com/hassaku63/chord-rambler/backend/internal/progression"
	"github.com/hassaku63/chord-rambler/backend/internal/query"
)

func slotBranches(t *testing.T, p progression.Progression, i int) []query.Branch {
	t.Helper()
	groups := slotCandidates(t, p, i)
	got, err := query.SlotBranches(p, i, groups)
	if err != nil {
		t.Fatalf("SlotBranches: %v", err)
	}
	return got
}

func slotBranchNames(t *testing.T, bs []query.Branch) string {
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

// The examples of #224 (the owner's call C2): the branches of a slot to fill.
func TestSlotBranchesExamples(t *testing.T) {
	none := progression.RoleNone
	tests := []struct {
		name  string
		p     progression.Progression
		i     int
		want  string
		seats string
	}{
		{"prepare in C [prepare] G7 C", inC(bar("C"), open(progression.RolePrepare), bar("G7"), bar("C")), 1,
			"Dm F Em", "Subdominant Subdominant Tonic"},
		{"close in C F G7 [close]", inC(bar("C"), bar("F"), bar("G7"), open(progression.RoleClose)), 3,
			"C Dm Bdim A E♭", "Tonic Subdominant Dominant SecondaryDominant Borrowed"},
		{"no role in the last slot after C F G7", inC(bar("C"), bar("F"), bar("G7"), open(none)), 3,
			"C Dm Bdim A E♭", "Tonic Subdominant Dominant SecondaryDominant Borrowed"},
		{"colour role after C", inC(bar("C"), open(progression.RoleSpread)), 1,
			"Dm Em G A E♭", "Subdominant Tonic Dominant SecondaryDominant Borrowed"},
		{"prepare undecided, next unchosen", inC(bar("C"), open(progression.RolePrepare), open(none)), 1,
			"Dm Em G A E♭", "Subdominant Tonic Dominant SecondaryDominant Borrowed"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := slotBranches(t, tt.p, tt.i)
			if names := slotBranchNames(t, got); names != tt.want {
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

// The branches of a last slot with no role are those of NextCandidates of
// the slots before it.
func TestSlotBranchesAtTheEndMatchNextCandidates(t *testing.T) {
	p := after("C", "F", "G7")
	want, err := query.Branches(p, candidates(t, p, 4))
	if err != nil {
		t.Fatal(err)
	}
	filled, err := p.Append(slot(progression.Unchosen(), 4))
	if err != nil {
		t.Fatal(err)
	}
	got := slotBranches(t, filled, filled.Len()-1)
	if slotBranchNames(t, got) != branchNames(t, want) {
		t.Errorf("slot branches = %q; next branches = %q", slotBranchNames(t, got), branchNames(t, want))
	}
	if branchSeats(got) != branchSeats(want) {
		t.Errorf("slot seats = %q; next seats = %q", branchSeats(got), branchSeats(want))
	}
}
