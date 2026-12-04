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

// In each of the twelve major keys, the branches after these progressions keep
// the seats and the degrees (and the target of a secondary dominant), the same
// input gives the same output, each branch is one of the candidates, seats do
// not repeat, and no branch is a variation of the last chord.
func TestBranchesProperties(t *testing.T) {
	inputs := []struct {
		p     progression.Progression
		beats int
	}{
		{after(), 4},
		{after("C"), 4},
		{after("C", "F"), 4},
		{after("C", "F", "G7"), 4},
		{after("C", "E7"), 4},
		{after("Dm7"), 4},
		{after("D7"), 4},
		{after("Gsus4"), 4},
		{after("C6"), 4},
		{after("Fm"), 4},
	}
	for _, in := range inputs {
		inC := branchSummary(t, in.p, in.beats)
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
			got := branchesOf(t, p, in.beats)
			if again := branchesOf(t, p, in.beats); !reflect.DeepEqual(got, again) {
				t.Errorf("%s major: two calls differ", tonic)
			}
			if s := branchSummaryOf(got); !reflect.DeepEqual(s, inC) {
				t.Errorf("%s major:\n got %v\nwant %v (C)", tonic, s, inC)
			}
			checkBranchInvariants(t, p, in.beats, got)
		}
	}
}

func branchesOf(t *testing.T, p progression.Progression, beats int) []query.Branch {
	t.Helper()
	groups := candidates(t, p, beats)
	got, err := query.Branches(p, groups)
	if err != nil {
		t.Fatalf("Branches: %v", err)
	}
	return got
}

func branchSummary(t *testing.T, p progression.Progression, beats int) []string {
	t.Helper()
	return branchSummaryOf(branchesOf(t, p, beats))
}

// branchSummaryOf writes each branch without its spelling: the seat, the
// degree, its alteration, the shape's intervals, and the target.
func branchSummaryOf(bs []query.Branch) []string {
	var out []string
	for _, b := range bs {
		pos := b.Candidate.Position
		target, _ := pos.Target()
		out = append(out, fmt.Sprintf("%s %d %d %v %d", b.Seat, pos.Degree(), pos.Alteration(), pos.Shape().Intervals(), target))
	}
	return out
}

func checkBranchInvariants(t *testing.T, p progression.Progression, beats int, bs []query.Branch) {
	t.Helper()
	groups := candidates(t, p, beats)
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
			among[key{pos.Degree(), pos.Alteration(), fmt.Sprint(pos.Shape().Intervals()), target}] = c
		}
	}
	seats := make(map[query.BranchSeat]bool)
	for _, b := range bs {
		if seats[b.Seat] {
			t.Errorf("seat %s repeats", b.Seat)
		}
		seats[b.Seat] = true
		pos := b.Candidate.Position
		target, _ := pos.Target()
		k := key{pos.Degree(), pos.Alteration(), fmt.Sprint(pos.Shape().Intervals()), target}
		if _, ok := among[k]; !ok {
			numeral, _ := notation.FormatRoman(pos)
			t.Errorf("branch %s (%s) is not among the candidates", b.Seat, numeral)
		}
	}
	if p.Len() == 0 {
		return
	}
	last, ok := p.Slots()[p.Len()-1].Content().Chord()
	if !ok {
		return
	}
	vs, err := query.Variations(last, p.Key())
	if errors.Is(err, query.ErrNoTriadQuality) {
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
			t.Errorf("branch %s is a variation of the last chord (%s)", b.Seat, name)
		}
	}
}
