package query

import (
	"fmt"

	"github.com/hassaku63/chord-rambler/backend/internal/material"
	"github.com/hassaku63/chord-rambler/backend/internal/progression"
	"github.com/hassaku63/chord-rambler/backend/internal/reading"
)

// SlotBranches chooses the branches from the groups of SlotCandidates for
// the slot at index i (#203 C2). "The last slot" of Branches is read as the
// slot before i; the next slot is not used for the choice. A slot with no
// role or a colour role uses the same rule as Branches. A structural role
// raises the seats among the candidates that fit it, then, if there are
// fewer than three branches, adds fitting candidates of unused roots, then
// fills from the seats of the candidates that do not fit. When none fit
// (every verdict is undecided, and so on), the choice is the same as
// Branches.
//
// The basis of the choice is School.
func SlotBranches(p progression.Progression, i int, groups []SlotCandidateGroup) ([]Branch, error) {
	if i < 0 || i >= p.Len() {
		return nil, fmt.Errorf("slot branches for slot %d of %d: %w", i, p.Len(), progression.ErrIndex)
	}
	excluded, err := excludedVariationsBefore(p, i)
	if err != nil {
		return nil, err
	}
	if !structuralRole(p.Slots()[i].Role()) || noneFit(groups) {
		return chooseBranches(plainSlotGroups(groups), excluded), nil
	}
	fits, rest := splitByFit(groups)
	out := chooseBranches(fits, excluded)
	if len(out) < 3 {
		out = addUnusedRoots(out, fits, excluded)
	}
	if len(out) < 3 {
		out = addUntil(out, chooseBranches(rest, excluded), 3)
	}
	for j := range out {
		out[j].Index = j + 1
	}
	return out, nil
}

func structuralRole(r progression.Role) bool {
	return r >= progression.RoleStable && r <= progression.RoleClose
}

func noneFit(groups []SlotCandidateGroup) bool {
	for _, g := range groups {
		for _, c := range g.Candidates {
			if c.Role != nil && c.Role.Fit == reading.RoleFits {
				return false
			}
		}
	}
	return true
}

func splitByFit(groups []SlotCandidateGroup) (fits, rest []CandidateGroup) {
	fits = make([]CandidateGroup, 0, len(groups))
	rest = make([]CandidateGroup, 0, len(groups))
	for _, g := range groups {
		var fitCs, restCs []Candidate
		for _, c := range g.Candidates {
			if c.Role != nil && c.Role.Fit == reading.RoleFits {
				fitCs = append(fitCs, c.Candidate)
			} else {
				restCs = append(restCs, c.Candidate)
			}
		}
		fits = append(fits, CandidateGroup{Kind: g.Kind, Candidates: fitCs})
		rest = append(rest, CandidateGroup{Kind: g.Kind, Candidates: restCs})
	}
	return fits, rest
}

func plainSlotGroups(groups []SlotCandidateGroup) []CandidateGroup {
	out := make([]CandidateGroup, 0, len(groups))
	for _, g := range groups {
		cs := make([]Candidate, 0, len(g.Candidates))
		for _, c := range g.Candidates {
			cs = append(cs, c.Candidate)
		}
		out = append(out, CandidateGroup{Kind: g.Kind, Candidates: cs})
	}
	return out
}

// addUnusedRoots appends fitting candidates whose root is not yet among the
// branches, in the order of the groups, skipping excluded chords, until there
// are three branches or no such candidate remains.
func addUnusedRoots(out []Branch, groups []CandidateGroup, excluded map[material.Chord]struct{}) []Branch {
	usedRoot := make(map[material.NoteName]struct{}, len(out))
	usedChord := make(map[material.Chord]struct{}, len(out))
	for _, b := range out {
		usedRoot[b.Candidate.Chord.Root()] = struct{}{}
		usedChord[b.Candidate.Chord] = struct{}{}
	}
	for _, g := range groups {
		for _, c := range g.Candidates {
			if len(out) >= 3 {
				return out
			}
			if _, skip := excluded[c.Chord]; skip {
				continue
			}
			if _, seen := usedChord[c.Chord]; seen {
				continue
			}
			if _, seen := usedRoot[c.Chord.Root()]; seen {
				continue
			}
			seat, ok := seatOf(c)
			if !ok {
				continue
			}
			out = append(out, Branch{Seat: seat, Candidate: c})
			usedRoot[c.Chord.Root()] = struct{}{}
			usedChord[c.Chord] = struct{}{}
		}
	}
	return out
}

func addUntil(out, more []Branch, n int) []Branch {
	used := make(map[material.Chord]struct{}, len(out))
	for _, b := range out {
		used[b.Candidate.Chord] = struct{}{}
	}
	for _, b := range more {
		if len(out) >= n {
			return out
		}
		if _, seen := used[b.Candidate.Chord]; seen {
			continue
		}
		out = append(out, b)
		used[b.Candidate.Chord] = struct{}{}
	}
	return out
}

func seatOf(c Candidate) (BranchSeat, bool) {
	switch c.Reading.Main.Kind {
	case reading.Diatonic:
		switch c.Reading.Main.Function {
		case reading.Tonic:
			return SeatTonic, true
		case reading.Subdominant:
			return SeatSubdominant, true
		case reading.Dominant:
			return SeatDominant, true
		default:
		}
	case reading.SecondaryDominant:
		return SeatSecondaryDominant, true
	case reading.Borrowed:
		return SeatBorrowed, true
	case reading.FactsOnly:
	}
	return 0, false
}
