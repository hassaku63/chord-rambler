package httpapi

import (
	"errors"
	"fmt"
	"net/http"

	"github.com/hassaku63/chord-rambler/backend/internal/catalog"
	"github.com/hassaku63/chord-rambler/backend/internal/material"
	"github.com/hassaku63/chord-rambler/backend/internal/progression"
	"github.com/hassaku63/chord-rambler/backend/internal/query"
	"github.com/hassaku63/chord-rambler/backend/internal/reading"
	"github.com/hassaku63/chord-rambler/backend/internal/text"
)

// The bodies of the contract's candidate operations.
type (
	nextCandidatesBody struct {
		Progression progressionBody `json:"progression"`
		Beats       int             `json:"beats"`
	}
	// slotCandidatesBody takes the slot as a pointer, so that a body without
	// it is refused rather than read as slot 0.
	slotCandidatesBody struct {
		Progression progressionBody `json:"progression"`
		Slot        *int            `json:"slot"`
	}
)

// The labels of the contract's Candidate and SlotCandidate. The
// labels the readings also have are written by the same functions.
type (
	candidateGroup[T any] struct {
		Kind       string `json:"kind"`
		Candidates []T    `json:"candidates"`
	}
	groupsResponse[T any] struct {
		Groups []candidateGroup[T] `json:"groups"`
	}
	candidateLabels struct {
		Chord       *chordNameLabel    `json:"chord"`
		Roman       *romanLabel        `json:"roman"`
		Members     notesLabel         `json:"members"`
		Reading     *chordReadingLabel `json:"reading"`
		RootMotion  *rootMotionLabel   `json:"rootMotion,omitempty"`
		CommonTones *commonTonesLabel  `json:"commonTones,omitempty"`
		Resolution  *resolutionLabel   `json:"resolution,omitempty"`
		Cadence     *cadenceLabel      `json:"cadence,omitempty"`
		Preference  *preferenceLabel   `json:"preference,omitempty"`
		Branch      *branchLabel       `json:"branch,omitempty"`
		Explanation explanation        `json:"explanation"`
	}
	// explanation is the contract's CandidateExplanation: the sentences text
	// makes from the labels of a candidate.
	explanation struct {
		Brief      *sentence    `json:"brief,omitempty"`
		Mechanism  []sentence   `json:"mechanism"`
		Impression []impression `json:"impression"`
	}
	// chordExplanation is the contract's ChordExplanation: the sentences text
	// makes from the labels of a slot's chord or of a variation.
	chordExplanation struct {
		Mechanism  []sentence   `json:"mechanism"`
		Impression []impression `json:"impression"`
	}
	// impression is the contract's Impression: a sentence of the expected
	// impression, with the style and the source of its entry.
	impression struct {
		Basis  string           `json:"basis"`
		Text   string           `json:"text"`
		Style  string           `json:"style"`
		Source impressionSource `json:"source"`
	}
	impressionSource struct {
		URL   string `json:"url"`
		Title string `json:"title"`
	}
	sentence struct {
		Basis string `json:"basis"`
		Text  string `json:"text"`
	}
	branchLabel struct {
		Basis string `json:"basis"`
		Index int    `json:"index"`
		Seat  string `json:"seat"`
	}
	slotCandidateLabels struct {
		candidateLabels
		NextResolution *resolutionLabel    `json:"nextResolution,omitempty"`
		NextCadence    *cadenceLabel       `json:"nextCadence,omitempty"`
		RoleFit        *candidateRoleLabel `json:"roleFit,omitempty"`
	}
	rootMotionLabel struct {
		Basis    string `json:"basis"`
		Interval string `json:"interval"`
	}
	commonTonesLabel struct {
		Basis string `json:"basis"`
		Count int    `json:"count"`
	}
	preferenceLabel struct {
		Basis      string `json:"basis"`
		From       string `json:"from"`
		To         string `json:"to"`
		Preference string `json:"preference"`
		Style      string `json:"style"`
	}
	candidateRoleLabel struct {
		Basis string   `json:"basis"`
		Fit   string   `json:"fit"`
		Unmet []string `json:"unmet"`
	}
)

// answer reads the body into B, asks the engine with ask and writes what it
// returns. A *requestError and an error of refusals are a 400 (or the status
// the request error carries); any other error is the server's (500).
func answer[B, O any](a *api, ask func(B) (O, error)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var body B
		if err := decodeBody(w, r, &body); err != nil {
			a.writeRequestError(w, err)
			return
		}
		out, err := ask(body)
		if err != nil {
			a.writeFailure(w, err)
			return
		}
		a.writeJSON(w, http.StatusOK, "application/json", out)
	}
}

func (a *api) writeFailure(w http.ResponseWriter, err error) {
	if re := (*requestError)(nil); errors.As(err, &re) {
		a.writeRequestError(w, re)
		return
	}
	if text, ok := refusalOf(err); ok {
		a.logger.Info("the engine refused the request", "error", err)
		if se := (*slotError)(nil); errors.As(err, &se) {
			a.writeProblemIn(w, http.StatusBadRequest, fmt.Sprintf("slot %d: %s", se.slot, text), &se.slot)
			return
		}
		a.writeProblem(w, http.StatusBadRequest, text)
		return
	}
	a.logger.Error("answering the query failed", "error", err)
	a.writeProblem(w, http.StatusInternalServerError, "")
}

// slotError names the slot an engine error is about, which the engine's own
// error does not carry as a value.
type slotError struct {
	slot int
	err  error
}

func (e *slotError) Error() string { return fmt.Sprintf("slot %d: %v", e.slot, e.err) }
func (e *slotError) Unwrap() error { return e.err }

func inSlot(slot int, err error) error {
	if err == nil {
		return nil
	}
	return &slotError{slot: slot, err: err}
}

func (a *api) nextCandidates() http.HandlerFunc {
	return answer(a, func(body nextCandidatesBody) (groupsResponse[candidateLabels], error) {
		p, err := body.Progression.progression()
		if err != nil {
			return groupsResponse[candidateLabels]{}, err
		}
		groups, err := query.NextCandidates(p, body.Beats, a.transitions)
		if err != nil {
			// The slot asked about is the one after the last.
			return groupsResponse[candidateLabels]{}, inSlot(p.Len(), err)
		}
		marks, err := branchMarksOf(p, groups)
		if err != nil {
			return groupsResponse[candidateLabels]{}, err
		}
		out := groupsResponse[candidateLabels]{Groups: make([]candidateGroup[candidateLabels], 0, len(groups))}
		for _, g := range groups {
			cg, err := groupOf(g.Kind, g.Candidates, func(c query.Candidate) (candidateLabels, error) {
				return labelsOf(c, marks[c.Chord], a.associations)
			})
			if err != nil {
				return groupsResponse[candidateLabels]{}, err
			}
			out.Groups = append(out.Groups, cg)
		}
		return out, nil
	})
}

func (a *api) slotCandidates() http.HandlerFunc {
	return answer(a, func(body slotCandidatesBody) (groupsResponse[slotCandidateLabels], error) {
		if body.Slot == nil {
			return groupsResponse[slotCandidateLabels]{}, badRequest("slot: required")
		}
		p, err := body.Progression.progression()
		if err != nil {
			return groupsResponse[slotCandidateLabels]{}, err
		}
		groups, err := query.SlotCandidates(p, *body.Slot, a.transitions)
		if err != nil {
			return groupsResponse[slotCandidateLabels]{}, inSlot(*body.Slot, err)
		}
		marks, err := slotBranchMarksOf(p, *body.Slot, groups)
		if err != nil {
			return groupsResponse[slotCandidateLabels]{}, err
		}
		out := groupsResponse[slotCandidateLabels]{Groups: make([]candidateGroup[slotCandidateLabels], 0, len(groups))}
		for _, g := range groups {
			cg, err := groupOf(g.Kind, g.Candidates, func(c query.SlotCandidate) (slotCandidateLabels, error) {
				return slotLabelsOf(c, marks[c.Chord], a.associations)
			})
			if err != nil {
				return groupsResponse[slotCandidateLabels]{}, err
			}
			out.Groups = append(out.Groups, cg)
		}
		return out, nil
	})
}

// groupOf writes one group of candidates with the labels of each.
func groupOf[C, O any](kind reading.Kind, cs []C, labels func(C) (O, error)) (candidateGroup[O], error) {
	out := candidateGroup[O]{Kind: kindID(kind), Candidates: make([]O, 0, len(cs))}
	for _, c := range cs {
		l, err := labels(c)
		if err != nil {
			return candidateGroup[O]{}, err
		}
		out.Candidates = append(out.Candidates, l)
	}
	return out, nil
}

// branchMarksOf maps each branch's chord to its mark, as query.Branches chooses
// them. A chord that is not a branch has no entry.
func branchMarksOf(p progression.Progression, groups []query.CandidateGroup) (map[material.Chord]*branchLabel, error) {
	branches, err := query.Branches(p, groups)
	if err != nil {
		return nil, err
	}
	out := make(map[material.Chord]*branchLabel, len(branches))
	school := basisID(query.School)
	for _, b := range branches {
		out[b.Candidate.Chord] = &branchLabel{
			Basis: school,
			Index: b.Index,
			Seat:  seatID(b.Seat),
		}
	}
	return out, nil
}

// slotBranchMarksOf maps each slot branch's chord to its mark, as
// query.SlotBranches chooses them. A chord that is not a branch has no entry.
func slotBranchMarksOf(p progression.Progression, i int, groups []query.SlotCandidateGroup) (map[material.Chord]*branchLabel, error) {
	branches, err := query.SlotBranches(p, i, groups)
	if err != nil {
		return nil, err
	}
	out := make(map[material.Chord]*branchLabel, len(branches))
	school := basisID(query.School)
	for _, b := range branches {
		out[b.Candidate.Chord] = &branchLabel{
			Basis: school,
			Index: b.Index,
			Seat:  seatID(b.Seat),
		}
	}
	return out, nil
}

// labelsOf writes the labels of a candidate and the explanation text makes of
// them. The numeral is written from the candidate's position. mark is the
// branch mark when the candidate is a branch.
func labelsOf(c query.Candidate, mark *branchLabel, as catalog.Associations) (candidateLabels, error) {
	name, err := chordNameOf(c.Chord)
	if err != nil {
		return candidateLabels{}, err
	}
	roman, err := romanAt(c.Position, c.Reading.Main)
	if err != nil {
		return candidateLabels{}, err
	}
	out := candidateLabels{
		Chord:       name,
		Roman:       roman,
		Members:     notesOf(c.Members.Basis(), c.Members.Notes),
		Reading:     chordReadingOf(c.Reading.Basis(), c.Reading.Main),
		Resolution:  resolutionOf(c.Resolution),
		Cadence:     cadenceOf(c.Cadence),
		Branch:      mark,
		Explanation: explanationOf(c, as),
	}
	if l := c.RootMotion; l != nil {
		out.RootMotion = &rootMotionLabel{Basis: basisID(l.Basis()), Interval: l.Interval.String()}
	}
	if l := c.CommonTones; l != nil {
		out.CommonTones = &commonTonesLabel{Basis: basisID(l.Basis()), Count: l.Count}
	}
	if l := c.Preference; l != nil {
		out.Preference = &preferenceLabel{
			Basis: basisID(l.Basis()), From: functionID(l.From), To: functionID(l.To),
			Preference: preferenceID(l.Preference), Style: styleID(l.Style),
		}
	}
	return out, nil
}

// slotLabelsOf writes the labels of a candidate for a slot to fill. mark is
// the branch mark when the candidate is a branch.
func slotLabelsOf(c query.SlotCandidate, mark *branchLabel, as catalog.Associations) (slotCandidateLabels, error) {
	base, err := labelsOf(c.Candidate, mark, as)
	if err != nil {
		return slotCandidateLabels{}, err
	}
	out := slotCandidateLabels{
		candidateLabels: base,
		NextResolution:  resolutionOf(c.NextResolution),
		NextCadence:     cadenceOf(c.NextCadence),
	}
	if l := c.Role; l != nil {
		unmet := make([]string, 0, len(l.Unmet))
		for _, u := range l.Unmet {
			unmet = append(unmet, conditionID(u))
		}
		out.RoleFit = &candidateRoleLabel{Basis: basisID(l.Basis()), Fit: roleFitID(l.Fit), Unmet: unmet}
	}
	return out, nil
}

func resolutionOf(l *query.ResolutionLabel) *resolutionLabel {
	if l == nil {
		return nil
	}
	return &resolutionLabel{Basis: basisID(l.Basis()), Resolution: resolutionID(l.Resolution)}
}

func cadenceOf(l *query.CadenceLabel) *cadenceLabel {
	if l == nil {
		return nil
	}
	return &cadenceLabel{Basis: basisID(l.Basis()), Cadence: cadenceID(l.Cadence)}
}

// explanationOf writes the brief, the mechanism and the impressions of a
// candidate, as text makes them from its labels and the catalogue of
// associations. The mechanism and the impressions are empty lists, not null,
// when nothing gives a sentence.
func explanationOf(c query.Candidate, as catalog.Associations) explanation {
	ss := text.Mechanism(c)
	out := explanation{Mechanism: make([]sentence, 0, len(ss)), Impression: impressionsOf(c.Cadence, as)}
	for _, s := range ss {
		out.Mechanism = append(out.Mechanism, sentenceOf(s))
	}
	if s, ok := text.Brief(c); ok {
		b := sentenceOf(s)
		out.Brief = &b
	}
	return out
}

// chordExplanationOf writes the mechanism and the impressions of a chord that
// is not a candidate, always as lists.
func chordExplanationOf(l text.ChordLabels, as catalog.Associations) chordExplanation {
	ss := text.ChordMechanism(l)
	out := chordExplanation{Mechanism: make([]sentence, 0, len(ss)), Impression: impressionsOf(l.Cadence, as)}
	for _, s := range ss {
		out.Mechanism = append(out.Mechanism, sentenceOf(s))
	}
	return out
}

// impressionsOf writes the impressions of a cadence, always as a list.
func impressionsOf(l *query.CadenceLabel, as catalog.Associations) []impression {
	is := text.Impressions(l, as)
	out := make([]impression, 0, len(is))
	for _, i := range is {
		out = append(out, impression{
			Basis:  basisID(i.Basis),
			Text:   i.Text,
			Style:  styleID(i.Style),
			Source: impressionSource{URL: i.Source.URL, Title: i.Source.Title},
		})
	}
	return out
}

func sentenceOf(s text.Sentence) sentence {
	return sentence{Basis: basisID(s.Basis), Text: s.Text}
}
