package text

import (
	"strings"

	"github.com/hassaku63/chord-rambler/backend/internal/notation"
	"github.com/hassaku63/chord-rambler/backend/internal/query"
	"github.com/hassaku63/chord-rambler/backend/internal/reading"
)

// Brief returns the brief (枝の一言) of a candidate: one fact, from the same
// labels as its mechanism, in the order of docs/architecture/explanations.md
// ("枝の一言"). The first label that says something gives it:
//
//  1. the cadence: 「正格終止」, 「変格終止」, 「半終止」;
//  2. the expected resolution from the chord before: 「前の和音が解決する先」;
//  3. the kind: the work of a diatonic function (「動き出す（サブドミナント）」),
//     the target of a secondary dominant (「Dm へ向かうドミナント」), the modes
//     a borrowed chord is borrowed from (「同主短調から借りた和音」);
//  4. for a chord read as facts only, the members: 「B♯・D𝄪・F𝄪 でできている」.
//
// An irregular resolution and a deceptive cadence are not a brief: they are
// left to the mechanism, and the next label is looked at. The brief carries
// the basis of its label, and Fact names the label.
func Brief(c query.Candidate) (Sentence, bool) {
	if s, ok := cadenceBrief(c.Cadence); ok {
		return s, true
	}
	if s, ok := resolutionBrief(c.Resolution); ok {
		return s, true
	}
	if c.Reading.Main.Kind == reading.FactsOnly {
		return membersBrief(c.Members)
	}
	return readingBrief(c.Reading)
}

func cadenceBrief(l *query.CadenceLabel) (Sentence, bool) {
	if l == nil || l.Cadence == reading.DeceptiveCadence {
		return Sentence{}, false
	}
	name, ok := cadenceWord(l.Cadence)
	if !ok {
		return Sentence{}, false
	}
	return Sentence{Text: name, Basis: l.Basis(), Fact: CadenceFact}, true
}

// resolutionBrief says the candidate is where the chord before resolves to.
// The label does not hold the chord before, so the brief does not name it.
func resolutionBrief(l *query.ResolutionLabel) (Sentence, bool) {
	if l == nil || l.Resolution != reading.ResolutionExpected {
		return Sentence{}, false
	}
	return Sentence{Text: "前の和音が解決する先", Basis: l.Basis(), Fact: ResolutionFact}, true
}

func readingBrief(l query.ReadingLabel) (Sentence, bool) {
	r := l.Main
	var text string
	var ok bool
	switch r.Kind {
	case reading.Diatonic:
		text, ok = diatonicBrief(r.Function)
	case reading.SecondaryDominant:
		var name string
		name, _, ok = targetOf(r.Key, r.Target)
		text = name + " へ向かうドミナント"
	case reading.Borrowed:
		var from string
		from, ok = borrowedFrom(r)
		text = from + "から借りた和音"
	case reading.FactsOnly:
		return Sentence{}, false
	}
	if !ok {
		return Sentence{}, false
	}
	return Sentence{Text: text, Basis: l.Basis(), Fact: ReadingFact}, true
}

// diatonicBrief is the work of the function in the words of the glossary. As
// the owner's examples on #204 write them, the name of the function follows
// the work of the tonic and the subdominant (「落ち着く（トニック）」), and not
// that of the dominant (「トニックへ向かう緊張を作る」).
func diatonicBrief(f reading.Function) (string, bool) {
	work, ok := functionWork(f)
	name, ok2 := functionWord(f)
	if !ok || !ok2 {
		return "", false
	}
	if f == reading.Dominant {
		return work, true
	}
	return work + "（" + name + "）", true
}

// membersBrief says the notes the chord is made of, root first, in their
// spelling (定義). No notes give none.
func membersBrief(l query.MembersLabel) (Sentence, bool) {
	if len(l.Notes) == 0 {
		return Sentence{}, false
	}
	names := make([]string, 0, len(l.Notes))
	for _, n := range l.Notes {
		names = append(names, notation.FormatNoteName(n))
	}
	return Sentence{Text: strings.Join(names, "・") + " でできている", Basis: l.Basis(), Fact: MembersFact}, true
}
