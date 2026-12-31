package query_test

import (
	"errors"
	"fmt"
	"reflect"
	"testing"

	"github.com/hassaku63/chord-rambler/backend/internal/material"
	"github.com/hassaku63/chord-rambler/backend/internal/notation"
	"github.com/hassaku63/chord-rambler/backend/internal/progression"
	"github.com/hassaku63/chord-rambler/backend/internal/query"
)

// In each of the twelve major keys, the slot branches keep the seats and
// the degrees, the same input gives the same output, each branch is one of
// the candidates, and no branch is a variation of the slot before.
func TestSlotBranchesProperties(t *testing.T) {
	none := progression.RoleNone
	inputs := []struct {
		p progression.Progression
		i int
	}{
		{inC(bar("C"), open(progression.RolePrepare), bar("G7"), bar("C")), 1},
		{inC(bar("C"), bar("F"), bar("G7"), open(progression.RoleClose)), 3},
		{inC(bar("C"), bar("F"), bar("G7"), open(none)), 3},
		{inC(bar("C"), open(progression.RoleSpread)), 1},
		{inC(bar("C"), open(progression.RolePrepare), open(none)), 1},
		{inC(bar("G7"), open(progression.RoleResolve)), 1},
		{inC(bar("C"), open(progression.RoleRise)), 1},
		{inC(open(progression.RolePrepare), bar("G7")), 0},
	}
	for _, in := range inputs {
		inC := branchSummaryOf(slotBranches(t, in.p, in.i))
		for _, tonic := range tonics {
			up, err := material.IntervalBetween(note("C"), note(tonic))
			if err != nil {
				t.Fatal(err)
			}
			p, err := in.p.Transpose(up)
			if errors.Is(err, material.ErrAlterOutOfRange) {
				continue
			}
			if err != nil {
				t.Fatal(err)
			}
			got := slotBranches(t, p, in.i)
			if again := slotBranches(t, p, in.i); !reflect.DeepEqual(got, again) {
				t.Errorf("%s major: two calls differ", tonic)
			}
			if s := branchSummaryOf(got); !reflect.DeepEqual(s, inC) {
				t.Errorf("%s major:\n got %v\nwant %v (C)", tonic, s, inC)
			}
			checkSlotBranchInvariants(t, p, in.i, got)
		}
	}
}

func checkSlotBranchInvariants(t *testing.T, p progression.Progression, i int, bs []query.Branch) {
	t.Helper()
	groups := slotCandidates(t, p, i)
	type key struct {
		degree int
		alter  material.Alteration
		shape  string
		target int
	}
	among := make(map[key]query.Candidate)
	for _, g := range groups {
		for _, c := range g.Candidates {
			pos := c.Position
			target, _ := pos.Target()
			among[key{pos.Degree(), pos.Alteration(), fmt.Sprint(pos.Shape().Intervals()), target}] = c.Candidate
		}
	}
	for _, b := range bs {
		pos := b.Candidate.Position
		target, _ := pos.Target()
		k := key{pos.Degree(), pos.Alteration(), fmt.Sprint(pos.Shape().Intervals()), target}
		if _, ok := among[k]; !ok {
			numeral, _ := notation.FormatRoman(pos)
			t.Errorf("branch %s (%s) is not among the candidates", b.Seat, numeral)
		}
	}
	if i == 0 {
		return
	}
	prev, ok := p.Slots()[i-1].Content().Chord()
	if !ok {
		return
	}
	vs, err := query.Variations(prev, p.Key())
	if errors.Is(err, query.ErrNoTriadQuality) || errors.Is(err, material.ErrAlterOutOfRange) {
		return
	}
	if err != nil {
		t.Fatalf("Variations: %v", err)
	}
	excluded := make(map[material.Chord]struct{}, len(vs))
	for _, v := range vs {
		excluded[v.Chord] = struct{}{}
	}
	for _, b := range bs {
		if _, skip := excluded[b.Candidate.Chord]; skip {
			name, _ := notation.FormatChord(b.Candidate.Chord)
			t.Errorf("branch %s is a variation of the slot before (%s)", b.Seat, name)
		}
	}
}
