package text

import (
	"strings"

	"github.com/hassaku63/chord-rambler/backend/internal/material"
	"github.com/hassaku63/chord-rambler/backend/internal/notation"
	"github.com/hassaku63/chord-rambler/backend/internal/query"
)

// ChordLabels are the labels of a chord that is not a candidate: the chord of
// a slot of the progression, or a variation. Resolution is how the chord of the
// slot before goes on to this one, as in query.Candidate: nil for a variation,
// a first slot and a slot after one with no chord. Cadence is nil for a
// variation; NoCadence gives no sentence either.
type ChordLabels struct {
	Chord      material.Chord
	Members    query.MembersLabel
	Reading    query.ReadingLabel
	Resolution *query.ResolutionLabel
	Cadence    *query.CadenceLabel
	Cautions   query.CautionsLabel
	OutOfKey   query.OutOfKeyLabel
}

// ChordMechanism returns the sentences of the mechanism of a chord that is not
// a candidate, in this order: the kind and the function, the resolution from
// the chord before, the cadence, one for each tension caution and the notes
// outside the key. A chord read as facts only gets no name, so its members
// take the place of the kind (docs/architecture/explanations.md, "言えないとき").
// No caution gives no sentence of a caution, and saying so is never put another
// way.
func ChordMechanism(l ChordLabels) []Sentence {
	var out []Sentence
	add := func(s Sentence, ok bool) {
		if ok {
			out = append(out, s)
		}
	}
	if s, ok := Reading(l.Reading); ok {
		out = append(out, s)
	} else {
		add(Members(l.Members))
	}
	add(Resolution(l.Resolution))
	add(Cadence(l.Cadence))
	out = append(out, Cautions(l.Chord, l.Cautions)...)
	add(OutOfKey(l.OutOfKey))
	return out
}

// Members returns the sentence of the notes the chord is made of, root first,
// in their spelling (定義): 「D・F・A・C でできている。」. No notes give none.
func Members(l query.MembersLabel) (Sentence, bool) {
	s, ok := membersBrief(l)
	if !ok {
		return Sentence{}, false
	}
	s.Text += "。"
	return s, true
}

// Cautions returns one sentence for each tension of the chord that tends to
// sound muddy (流儀; docs/architecture/theory-conventions.md, 5), with the
// chord tone a half step below it: 「F は E の半音上にあり、重ねると濁りやすい。」.
// No caution gives no sentence. A note that cannot be spelled gives none.
func Cautions(c material.Chord, l query.CautionsLabel) []Sentence {
	var out []Sentence
	for _, caution := range l.Cautions {
		tension, err := c.Root().Transpose(caution.Tension)
		if err != nil {
			continue
		}
		tone, err := c.Root().Transpose(caution.ChordTone)
		if err != nil {
			continue
		}
		out = append(out, Sentence{
			Text: notation.FormatNoteName(tension) + " は " + notation.FormatNoteName(tone) +
				" の半音上にあり、重ねると濁りやすい。",
			Basis: l.Basis(),
			Fact:  CautionFact,
		})
	}
	return out
}

// OutOfKey returns the sentence of the members of the chord outside the key
// (計算): 「A♭ はダイアトニックでない音。」, 「A♭、E♭ はダイアトニックでない音。」. No notes give none.
func OutOfKey(l query.OutOfKeyLabel) (Sentence, bool) {
	if len(l.Notes) == 0 {
		return Sentence{}, false
	}
	names := make([]string, 0, len(l.Notes))
	for _, n := range l.Notes {
		names = append(names, notation.FormatNoteName(n))
	}
	return Sentence{Text: strings.Join(names, "、") + " はダイアトニックでない音。", Basis: l.Basis(), Fact: OutOfKeyFact}, true
}
