package query

import (
	"errors"
	"fmt"

	"github.com/hassaku63/chord-rambler/backend/internal/material"
	"github.com/hassaku63/chord-rambler/backend/internal/progression"
	"github.com/hassaku63/chord-rambler/backend/internal/reading"
)

// BranchSeat is one of the five seats a branch fills (席 in
// docs/architecture/theory-conventions.md, 8).
type BranchSeat int

// The five seats of a branch, in the fixed names of the school. The order of
// the constants is not the order of the branches: diatonic seats follow the
// order of the candidates, and the secondary-dominant and borrowed seats come
// after them.
const (
	SeatTonic BranchSeat = iota + 1
	SeatSubdominant
	SeatDominant
	SeatSecondaryDominant
	SeatBorrowed
)

// String returns the name of the constant, for tests and logs.
func (s BranchSeat) String() string {
	switch s {
	case SeatTonic:
		return "Tonic"
	case SeatSubdominant:
		return "Subdominant"
	case SeatDominant:
		return "Dominant"
	case SeatSecondaryDominant:
		return "SecondaryDominant"
	case SeatBorrowed:
		return "Borrowed"
	default:
		return fmt.Sprintf("BranchSeat(%d)", int(s))
	}
}

// Branch is one branch chosen from the candidates of NextCandidates: which
// seat it fills and which candidate represents it. Index is the 1-based order
// among the branches returned.
type Branch struct {
	Index     int
	Seat      BranchSeat
	Candidate Candidate
}

// Branches chooses the branches from the groups of NextCandidates
// (docs/architecture/theory-conventions.md, 8; the owner's call A1·B1 on
// #203). p is the progression those groups were asked for: its last chord's
// variations (#115) are not chosen as representatives. When the last slot
// holds no chord, or the chord has no list of variations (ErrNoTriadQuality,
// or material.ErrAlterOutOfRange when a variation cannot be spelt), nothing is
// excluded.
//
// There are five seats: tonic, subdominant and dominant among the diatonic
// candidates, then secondary dominant, then borrowed. Each seat picks one
// representative. The three diatonic seats keep the order their
// representatives have in the candidates; the other two seats follow them.
//
// The basis of the choice is School.
func Branches(p progression.Progression, groups []CandidateGroup) ([]Branch, error) {
	excluded, err := excludedVariationsBefore(p, p.Len())
	if err != nil {
		return nil, err
	}
	return chooseBranches(groups, excluded), nil
}

// chooseBranches is Branches given the set of chords already excluded.
func chooseBranches(groups []CandidateGroup, excluded map[material.Chord]struct{}) []Branch {
	var diatonic, secondary, borrowed []indexedCandidate
	order := 0
	for _, g := range groups {
		for _, c := range g.Candidates {
			ic := indexedCandidate{order: order, c: c}
			order++
			switch g.Kind {
			case reading.Diatonic:
				diatonic = append(diatonic, ic)
			case reading.SecondaryDominant:
				secondary = append(secondary, ic)
			case reading.Borrowed:
				borrowed = append(borrowed, ic)
			case reading.FactsOnly:
				// NextCandidates never returns this kind.
			}
		}
	}
	var seats []seatRep
	for _, s := range []struct {
		seat BranchSeat
		cs   []indexedCandidate
	}{
		{SeatTonic, byFunction(diatonic, reading.Tonic)},
		{SeatSubdominant, byFunction(diatonic, reading.Subdominant)},
		{SeatDominant, byFunction(diatonic, reading.Dominant)},
	} {
		if r, ok := pickRepresentative(s.cs, excluded); ok {
			seats = append(seats, seatRep{seat: s.seat, rep: r})
		}
	}
	// Diatonic seats in the order their representatives appear in the candidates.
	sortSeatsByOrder(seats)

	var out []Branch
	for _, s := range seats {
		out = append(out, Branch{Seat: s.seat, Candidate: s.rep.c})
	}

	if r, ok := pickSecondary(secondary, seats, excluded); ok {
		out = append(out, Branch{Seat: SeatSecondaryDominant, Candidate: r.c})
	}
	if r, ok := pickFirst(borrowed, excluded); ok {
		out = append(out, Branch{Seat: SeatBorrowed, Candidate: r.c})
	}
	for i := range out {
		out[i].Index = i + 1
	}
	return out
}

type seatRep struct {
	seat BranchSeat
	rep  indexedCandidate
}

type indexedCandidate struct {
	order int
	c     Candidate
}

func byFunction(cs []indexedCandidate, f reading.Function) []indexedCandidate {
	var out []indexedCandidate
	for _, c := range cs {
		if c.c.Reading.Main.Function == f {
			out = append(out, c)
		}
	}
	return out
}

// pickRepresentative prefers a candidate whose resolution from the last slot
// is expected, otherwise the first in the given order, skipping excluded
// chords.
func pickRepresentative(cs []indexedCandidate, excluded map[material.Chord]struct{}) (indexedCandidate, bool) {
	var first indexedCandidate
	var haveFirst bool
	for _, c := range cs {
		if _, skip := excluded[c.c.Chord]; skip {
			continue
		}
		if !haveFirst {
			first, haveFirst = c, true
		}
		if c.c.Resolution != nil && c.c.Resolution.Resolution == reading.ResolutionExpected {
			return c, true
		}
	}
	return first, haveFirst
}

func pickFirst(cs []indexedCandidate, excluded map[material.Chord]struct{}) (indexedCandidate, bool) {
	for _, c := range cs {
		if _, skip := excluded[c.c.Chord]; skip {
			continue
		}
		return c, true
	}
	return indexedCandidate{}, false
}

// pickSecondary picks the secondary dominant whose target is the degree of a
// diatonic representative, trying those seats in the order of the branches.
// When none match, it picks the first non-excluded secondary dominant.
func pickSecondary(cs []indexedCandidate, diatonic []seatRep, excluded map[material.Chord]struct{}) (indexedCandidate, bool) {
	for _, s := range diatonic {
		deg := s.rep.c.Position.Degree()
		for _, c := range cs {
			if _, skip := excluded[c.c.Chord]; skip {
				continue
			}
			if c.c.Reading.Main.Target == deg {
				return c, true
			}
		}
	}
	return pickFirst(cs, excluded)
}

func sortSeatsByOrder(seats []seatRep) {
	for i := 1; i < len(seats); i++ {
		for j := i; j > 0 && seats[j].rep.order < seats[j-1].rep.order; j-- {
			seats[j], seats[j-1] = seats[j-1], seats[j]
		}
	}
}

// excludedVariationsBefore returns the set of chords that are variations of
// the chord in the slot before index i. An empty set means nothing is
// excluded: i is 0, the slot before holds no chord, or that chord has no
// list of variations.
func excludedVariationsBefore(p progression.Progression, i int) (map[material.Chord]struct{}, error) {
	out := make(map[material.Chord]struct{})
	if i <= 0 {
		return out, nil
	}
	last, ok := p.Slots()[i-1].Content().Chord()
	if !ok {
		return out, nil
	}
	vs, err := Variations(last, p.Key())
	if err != nil {
		// No list of variations: a triad that is not major, minor or
		// diminished, or a variation that cannot be spelt (dim7 on C♭).
		if errors.Is(err, ErrNoTriadQuality) || errors.Is(err, material.ErrAlterOutOfRange) {
			return out, nil
		}
		return nil, fmt.Errorf("branches: %w", err)
	}
	for _, v := range vs {
		out[v.Chord] = struct{}{}
	}
	return out, nil
}
