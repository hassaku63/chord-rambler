package text

import (
	"strconv"
	"strings"

	"github.com/hassaku63/chord-rambler/backend/internal/material"
	"github.com/hassaku63/chord-rambler/backend/internal/notation"
	"github.com/hassaku63/chord-rambler/backend/internal/query"
	"github.com/hassaku63/chord-rambler/backend/internal/reading"
)

// Sentence is one sentence of an explanation, the basis of the label it is
// made from and which label that is. It ends in the way
// docs/architecture/explanations.md ("`Basis` ごとの言い方") allows for the
// basis.
type Sentence struct {
	Text  string
	Basis query.Basis
	Fact  Fact
}

// Fact names the label of a candidate or of a chord (ChordLabels) a sentence
// states. A brief and the mechanism of the same candidate that share a Fact
// state the same label.
type Fact int

// The labels of query.Candidate, then those only ChordLabels has. The zero
// value names none.
const (
	ReadingFact Fact = iota + 1
	ResolutionFact
	CadenceFact
	RootMotionFact
	CommonTonesFact
	PreferenceFact
	MembersFact
	CautionFact
	OutOfKeyFact
)

// Mechanism returns the sentences of the mechanism (しくみ) of a candidate,
// one for each of its labels that has one, in this order: the kind and the
// function, the resolution from the chord before, the cadence, the root
// motion, the common tones and the preference. A label the candidate does not
// carry, or one whose value says nothing (NoResolution, NoCadence), gives no
// sentence. The members give none yet.
func Mechanism(c query.Candidate) []Sentence {
	var out []Sentence
	add := func(s Sentence, ok bool) {
		if ok {
			out = append(out, s)
		}
	}
	add(Reading(c.Reading))
	add(Resolution(c.Resolution))
	add(Cadence(c.Cadence))
	add(RootMotion(c.RootMotion))
	add(CommonTones(c.CommonTones))
	add(Preference(c.Preference))
	return out
}

// Reading returns the sentence of the kind of the main reading and, for a
// diatonic chord, its function (流儀): 「ダイアトニックの和音で、ドミナントとして
// 働き、トニックへ向かう緊張を作る。」, 「Dm（ii）へ向かうドミナントで、
// セカンダリー・ドミナントと呼ぶ。」, 「同主短調から借りた和音で、借用和音と呼ぶ。」.
// A chord read as facts only gets no name, so no sentence
// (docs/architecture/explanations.md, "言えないとき"); nor does a reading that
// lacks what its kind needs (a function, a target of 2 to 6, a mode).
func Reading(l query.ReadingLabel) (Sentence, bool) {
	r := l.Main
	var text string
	var ok bool
	switch r.Kind {
	case reading.Diatonic:
		text, ok = diatonic(r.Function)
	case reading.SecondaryDominant:
		text, ok = secondaryDominant(r.Key, r.Target)
	case reading.Borrowed:
		text, ok = borrowed(r)
	case reading.FactsOnly:
		return Sentence{}, false
	}
	if !ok {
		return Sentence{}, false
	}
	return Sentence{Text: text, Basis: l.Basis(), Fact: ReadingFact}, true
}

func diatonic(f reading.Function) (string, bool) {
	name, ok := functionWord(f)
	work, ok2 := functionWork(f)
	if !ok || !ok2 {
		return "", false
	}
	return "ダイアトニックの和音で、" + name + "として働き、" + work + "。", true
}

// secondaryDominant says the chord the target degree holds in the key, by its
// name and its Roman numeral, both written by notation.
func secondaryDominant(key material.Scale, target int) (string, bool) {
	name, numeral, ok := targetOf(key, target)
	if !ok {
		return "", false
	}
	return name + "（" + numeral + "）へ向かうドミナントで、セカンダリー・ドミナントと呼ぶ。", true
}

// targetOf returns the name and the Roman numeral of the triad the target
// degree (2 to 6) of a secondary dominant holds in the key, both written by
// notation. Another degree has none.
func targetOf(key material.Scale, target int) (name, numeral string, ok bool) {
	if target < 2 || target > 6 {
		return "", "", false
	}
	triad := diatonicTriad(key, target)
	name, err := notation.FormatChord(triad)
	if err != nil {
		panic(err) // a triad of a scale is major, minor or diminished, all named
	}
	pos, err := material.NewPosition(target, material.Natural, material.ShapeOf(triad))
	if err != nil {
		panic(err) // the degree is 2 to 6
	}
	numeral, err = notation.FormatRoman(pos)
	if err != nil {
		panic(err) // the shape is a triad without a bass
	}
	return name, numeral, true
}

// diatonicTriad returns the triad of the scale on the degree: the root, and
// the notes of the scale a third and a fifth above it.
func diatonicTriad(key material.Scale, degree int) material.Chord {
	notes := key.Notes()
	root := notes[degree-1]
	intervals := make([]material.Interval, 0, 2)
	for _, steps := range []int{2, 4} {
		// Two notes of a scale a third or a fifth apart are two naturals
		// moved by the same interval, which always has a quality.
		iv, err := material.IntervalBetween(root, notes[(degree-1+steps)%len(notes)])
		if err != nil {
			panic(err)
		}
		intervals = append(intervals, iv)
	}
	c, err := material.NewChord(root, intervals...)
	if err != nil {
		panic(err) // the notes of the scale are in range
	}
	return c
}

// borrowed says the modes the chord is borrowed from (borrowedFrom).
func borrowed(r reading.Reading) (string, bool) {
	from, ok := borrowedFrom(r)
	if !ok {
		return "", false
	}
	return from + "から借りた和音で、借用和音と呼ぶ。", true
}

// borrowedFrom names the modes a borrowed chord is borrowed from: the parallel
// minor when they hold the natural minor (reading.Reading.FromParallelMinor),
// and otherwise the modes by name, in the order of material.Mode. No modes, or
// a mode without a name, names none.
func borrowedFrom(r reading.Reading) (string, bool) {
	if r.FromParallelMinor() {
		return "同主短調", true
	}
	names := make([]string, 0, len(r.Modes))
	for _, m := range r.Modes {
		w, ok := modeWord(m)
		if !ok {
			return "", false
		}
		names = append(names, w)
	}
	if len(names) == 0 {
		return "", false
	}
	return strings.Join(names, "、"), true
}

// Resolution returns the sentence of how the chord before goes on to the
// candidate (流儀): 「前の和音が期待した先へ進み、この動きを解決と呼ぶ。」. No
// label, or NoResolution, gives none.
func Resolution(l *query.ResolutionLabel) (Sentence, bool) {
	if l == nil {
		return Sentence{}, false
	}
	var text string
	switch l.Resolution {
	case reading.ResolutionExpected:
		text = "前の和音が期待した先へ進み、この動きを解決と呼ぶ。"
	case reading.ResolutionIrregular:
		text = "前の和音が期待した先と違う和音へ進み、この動きを変則と呼ぶ。"
	case reading.NoResolution:
		return Sentence{}, false
	}
	if text == "" {
		return Sentence{}, false
	}
	return Sentence{Text: text, Basis: l.Basis(), Fact: ResolutionFact}, true
}

// Cadence returns the sentence of the cadence the candidate ends its phrase
// with (流儀): 「フレーズの終わりのこの動きを、正格終止と呼ぶ。」. No label, or
// NoCadence, gives none.
func Cadence(l *query.CadenceLabel) (Sentence, bool) {
	if l == nil {
		return Sentence{}, false
	}
	name, ok := cadenceWord(l.Cadence)
	if !ok {
		return Sentence{}, false
	}
	return Sentence{Text: "フレーズの終わりのこの動きを、" + name + "と呼ぶ。", Basis: l.Basis(), Fact: CadenceFact}, true
}

// RootMotion returns the sentence of the interval up from the root of the
// chord before to the root of the candidate (計算), in the words the glossary
// defines root motion with: 「前の和音から、根音が完全 4 度上へ動く。」. A perfect
// unison is said as the same root. No label gives none.
func RootMotion(l *query.RootMotionLabel) (Sentence, bool) {
	if l == nil {
		return Sentence{}, false
	}
	iv := l.Interval
	if iv.Number() == 1 && iv.Quality() == material.Perfect {
		return Sentence{Text: "根音は前の和音と同じ。", Basis: l.Basis(), Fact: RootMotionFact}, true
	}
	q, ok := qualityWord(iv.Quality())
	if !ok {
		return Sentence{}, false
	}
	return Sentence{
		Text:  "前の和音から、根音が" + q + " " + strconv.Itoa(iv.Number()) + " 度上へ動く。",
		Basis: l.Basis(),
		Fact:  RootMotionFact,
	}, true
}

// CommonTones returns the sentence of how many notes the chord before and the
// candidate share (計算): 「前の和音との共通音が 1 つある。」, or 「前の和音との共通音は
// ない。」 for none. No label, or a negative count, gives none.
func CommonTones(l *query.CommonTonesLabel) (Sentence, bool) {
	switch {
	case l == nil || l.Count < 0:
		return Sentence{}, false
	case l.Count == 0:
		return Sentence{Text: "前の和音との共通音はない。", Basis: l.Basis(), Fact: CommonTonesFact}, true
	default:
		return Sentence{Text: "前の和音との共通音が " + strconv.Itoa(l.Count) + " つある。", Basis: l.Basis(), Fact: CommonTonesFact}, true
	}
}

// Preference returns the sentence of how often the function of the chord
// before moves to that of the candidate (慣習), as a frequency within the
// style of the label: 「クラシックでは、S から D への動きはよく使われる。」. The
// preference is of the move between the functions, so the sentence names the
// functions, not the chords. No label, Unstated, grounds other than a
// convention, or a function or style without a word gives none.
func Preference(l *query.PreferenceLabel) (Sentence, bool) {
	if l == nil || l.Basis() != query.Convention {
		return Sentence{}, false
	}
	style, ok := styleWord(l.Style)
	from, ok2 := functionMark(l.From)
	to, ok3 := functionMark(l.To)
	how, ok4 := preferenceWord(l.Preference)
	if !ok || !ok2 || !ok3 || !ok4 {
		return Sentence{}, false
	}
	return Sentence{
		Text:  style + "では、" + from + " から " + to + " への動きは" + how + "。",
		Basis: l.Basis(),
		Fact:  PreferenceFact,
	}, true
}
