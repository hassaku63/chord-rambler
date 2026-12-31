package text_test

import (
	"fmt"
	"strings"
	"testing"

	"github.com/hassaku63/chord-rambler/backend/internal/catalog"
	"github.com/hassaku63/chord-rambler/backend/internal/material"
	"github.com/hassaku63/chord-rambler/backend/internal/notation"
	"github.com/hassaku63/chord-rambler/backend/internal/query"
	"github.com/hassaku63/chord-rambler/backend/internal/reading"
	"github.com/hassaku63/chord-rambler/backend/internal/text"
)

// endings is how a sentence of each basis may end
// (docs/architecture/explanations.md, "`Basis` ごとの言い方"): a definition or
// a computation is said outright; a rule of the school as a name or as the
// work of a function, in the words of the glossary; a convention as a
// frequency; a tension caution as one, and no more (誤り 3: "濁りやすい", not
// a rule). A basis missing here has no sentence yet, so any sentence of it
// fails.
var endings = map[query.Basis][]string{
	query.Definition:  {"へ動く。", "と同じ。", "つある。", "はない。", "でできている。"},
	query.Computation: {"へ動く。", "と同じ。", "つある。", "はない。", "はダイアトニックでない音。"},
	query.School:      {"と呼ぶ。", "落ち着く。", "動き出す。", "緊張を作る。", "重ねると濁りやすい。"},
	query.Convention:  {"はよく使われる。", "はより少ない。"},
	query.Association: {"と感じられやすい。", "に感じられやすい。"},
}

// forbidden are the words no sentence says (誤り 3 and "ユーザーの選択への言葉" in
// docs/architecture/explanations.md): no caution is not "does not sound
// muddy", and no choice of the user is wrong.
var forbidden = []string{"濁らない", "安全", "使える", "使えない", "誤り", "間違い"}

// briefEndings is how a brief of each basis may end: as the sentences may, but
// a phrase without the full stop (docs/architecture/explanations.md, "枝の一言").
var briefEndings = map[query.Basis][]string{
	query.Definition: {"でできている"},
	query.School: {
		"正格終止", "変格終止", "半終止", "解決する先",
		"（トニック）", "（サブドミナント）", "緊張を作る", "へ向かうドミナント", "借りた和音",
	},
}

// checkSentence reports what is wrong with a sentence of the basis: no text,
// an ending its basis does not allow, or a forbidden word.
func checkSentence(s text.Sentence) []string {
	return checkEnding(s, endings)
}

// checkBrief reports what is wrong with a brief as checkSentence does, by the
// endings of a brief.
func checkBrief(s text.Sentence) []string {
	return checkEnding(s, briefEndings)
}

func checkEnding(s text.Sentence, endings map[query.Basis][]string) []string {
	var out []string
	if s.Text == "" {
		out = append(out, "no text")
	}
	allowed := false
	for _, e := range endings[s.Basis] {
		if strings.HasSuffix(s.Text, e) {
			allowed = true
		}
	}
	if !allowed {
		out = append(out, fmt.Sprintf("%v does not end so", s.Basis))
	}
	for _, w := range forbidden {
		if strings.Contains(s.Text, w) {
			out = append(out, "says "+w)
		}
	}
	return out
}

func TestCheckSentenceRefusesWhatTheBasisDoesNotAllow(t *testing.T) {
	bad := []text.Sentence{
		{Text: "sus4 は浮遊感を生む。", Basis: query.School},
		{Text: "V のあとは I に進む。", Basis: query.School},
		{Text: "借用和音と呼ぶ。", Basis: query.Computation},
		{Text: "前の和音から、根音が完全 4 度上へ動く。", Basis: query.Convention},
		{Text: "クラシックでは、S から D への動きはよく使われる。", Basis: query.Basis(0)},
		{Text: "このテンションは濁らないと呼ぶ。", Basis: query.School},
		{Text: "A♭ はダイアトニックでない音。", Basis: query.School},
		{Text: "F は E の半音上にあり、重ねると濁りやすい。", Basis: query.Computation},
		{Text: "D・F・A でできている。", Basis: query.School},
		{Text: "クラシックでは、正格終止は、終わったと感じられやすい。", Basis: query.School},
		{Text: "正格終止は終わった感じを生む。", Basis: query.Association},
		{Text: "", Basis: query.School},
	}
	for _, s := range bad {
		if len(checkSentence(s)) == 0 {
			t.Errorf("%q (%v) passed", s.Text, s.Basis)
		}
	}
}

// values returns every constant of an enumeration from first on, as its String
// names them: the walk stops at the first value String writes as name(n). The
// lint (exhaustive) keeps the switches of the text over the same constants.
func values[T ~int](name string, first T) []T {
	var out []T
	for v := first; fmt.Sprint(v) != fmt.Sprintf("%s(%d)", name, int(v)); v++ {
		out = append(out, v)
	}
	return out
}

// withInvalid adds the value before the first and the one after the last,
// which are none of the constants.
func withInvalid[T ~int](vs []T) []T {
	return append([]T{vs[0] - 1, vs[len(vs)-1] + 1}, vs...)
}

// check fails the test for a sentence that is wrong, or whose basis is not that
// of its label.
func check(t *testing.T, label any, want query.Basis, s text.Sentence, ok bool) {
	t.Helper()
	if !ok {
		return
	}
	for _, p := range checkSentence(s) {
		t.Errorf("%+v: %q: %s", label, s.Text, p)
	}
	if s.Basis != want {
		t.Errorf("%+v: basis %v, want that of the label, %v", label, s.Basis, want)
	}
}

// Every value of every label the mechanism reads gives either no sentence or
// one that ends as its basis allows, with the basis of the label, and with no
// forbidden word. The values that say something give a sentence.
func TestEverySentenceEndsAsItsBasisAllows(t *testing.T) {
	t.Run("reading", testReadingSentences)
	t.Run("resolution", func(t *testing.T) {
		if _, ok := text.Resolution(nil); ok {
			t.Error("no label gave a sentence")
		}
		for _, r := range withInvalid(values("Resolution", reading.NoResolution)) {
			l := query.ResolutionLabel{Resolution: r}
			s, ok := text.Resolution(&l)
			check(t, l, l.Basis(), s, ok)
			says := r == reading.ResolutionExpected || r == reading.ResolutionIrregular
			if ok != says {
				t.Errorf("%v: sentence %v, want %v", r, ok, says)
			}
		}
	})
	t.Run("cadence", func(t *testing.T) {
		if _, ok := text.Cadence(nil); ok {
			t.Error("no label gave a sentence")
		}
		valid := values("Cadence", reading.NoCadence)
		for _, c := range withInvalid(valid) {
			l := query.CadenceLabel{Cadence: c}
			s, ok := text.Cadence(&l)
			check(t, l, l.Basis(), s, ok)
			says := c != reading.NoCadence && c >= valid[0] && c <= valid[len(valid)-1]
			if ok != says {
				t.Errorf("%v: sentence %v, want %v", c, ok, says)
			}
		}
	})
	t.Run("root motion", func(t *testing.T) {
		if _, ok := text.RootMotion(nil); ok {
			t.Error("no label gave a sentence")
		}
		for number := 1; number <= 13; number++ {
			for _, q := range values("Quality", material.Perfect) {
				iv, err := material.NewInterval(number, q)
				if err != nil {
					continue
				}
				l := query.RootMotionLabel{Interval: iv}
				s, ok := text.RootMotion(&l)
				check(t, l, l.Basis(), s, ok)
				if !ok {
					t.Errorf("%v: no sentence", iv)
				}
			}
		}
	})
	t.Run("common tones", func(t *testing.T) {
		if _, ok := text.CommonTones(nil); ok {
			t.Error("no label gave a sentence")
		}
		for n := -1; n <= 12; n++ {
			l := query.CommonTonesLabel{Count: n}
			s, ok := text.CommonTones(&l)
			check(t, l, l.Basis(), s, ok)
			if ok != (n >= 0) {
				t.Errorf("%d: sentence %v", n, ok)
			}
		}
	})
	t.Run("preference", testPreferenceSentences)
}

func testReadingSentences(t *testing.T) {
	modes := values("Mode", material.Ionian)
	kinds := withInvalid(values("Kind", reading.FactsOnly))
	functions := withInvalid(values("Function", reading.NoFunction))
	for _, tonic := range tonics {
		key := major(t, tonic)
		for _, kind := range kinds {
			for _, f := range functions {
				for target := -1; target <= 8; target++ {
					// Every set of modes, in the order of material.Mode, and nil.
					for set := range 1 << len(modes) {
						var ms []material.Mode
						for i, m := range modes {
							if set&(1<<i) != 0 {
								ms = append(ms, m)
							}
						}
						l := query.ReadingLabel{Main: reading.Reading{Key: key, Kind: kind, Function: f, Target: target, Modes: ms}}
						s, ok := text.Reading(l)
						check(t, l.Main, l.Basis(), s, ok)
						if ok && kind == reading.FactsOnly {
							t.Errorf("%+v: facts only gave %q", l.Main, s.Text)
						}
						// With no other label, the brief is of the reading, and
						// there is one exactly when the reading has a sentence.
						b, bok := text.Brief(query.Candidate{Reading: l})
						if bok != ok {
							t.Errorf("%+v: brief %v, sentence %v", l.Main, bok, ok)
						}
						if bok {
							checkBriefOf(t, l.Main, text.ReadingFact, l.Basis(), b)
						}
					}
				}
			}
		}
	}
	// The readings the engine returns all give a sentence.
	for _, l := range []reading.Reading{
		{Kind: reading.Diatonic, Function: reading.Tonic},
		{Kind: reading.Diatonic, Function: reading.Subdominant},
		{Kind: reading.Diatonic, Function: reading.Dominant},
		{Kind: reading.SecondaryDominant, Target: 2},
		{Kind: reading.SecondaryDominant, Target: 6},
		{Kind: reading.Borrowed, Modes: []material.Mode{material.Aeolian}},
		{Kind: reading.Borrowed, Modes: []material.Mode{material.Locrian}},
	} {
		if _, ok := text.Reading(query.ReadingLabel{Main: l}); !ok {
			t.Errorf("%+v: no sentence", l)
		}
	}
}

func testPreferenceSentences(t *testing.T) {
	if _, ok := text.Preference(nil); ok {
		t.Error("no label gave a sentence")
	}
	functions := withInvalid(values("Function", reading.NoFunction))
	for _, from := range functions {
		for _, to := range functions {
			for _, p := range withInvalid(values("Preference", catalog.Common)) {
				for _, style := range withInvalid(values("Style", catalog.Classical)) {
					for _, g := range withInvalid(values("Grounds", catalog.Convention)) {
						l := query.PreferenceLabel{From: from, To: to, Preference: p, Style: style, Grounds: g}
						s, ok := text.Preference(&l)
						check(t, l, l.Basis(), s, ok)
						says := isFunction(from) && isFunction(to) &&
							(p == catalog.Common || p == catalog.LessCommon) &&
							style == catalog.Classical && g == catalog.Convention
						if ok != says {
							t.Errorf("%+v: sentence %v, want %v", l, ok, says)
						}
					}
				}
			}
		}
	}
}

func isFunction(f reading.Function) bool {
	return f == reading.Tonic || f == reading.Subdominant || f == reading.Dominant
}

var tonics = []string{"C", "G", "D", "A", "E", "B", "F♯", "D♭", "A♭", "E♭", "B♭", "F"}

func major(t *testing.T, tonic string) material.Scale {
	t.Helper()
	n, err := notation.ParseNoteName(tonic)
	if err != nil {
		t.Fatal(err)
	}
	key, err := material.NewScale(n, material.Ionian)
	if err != nil {
		t.Fatal(err)
	}
	return key
}
