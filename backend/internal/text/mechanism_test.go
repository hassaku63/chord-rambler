package text_test

import (
	"slices"
	"strings"
	"testing"

	"github.com/hassaku63/chord-rambler/backend/internal/catalog"
	"github.com/hassaku63/chord-rambler/backend/internal/material"
	"github.com/hassaku63/chord-rambler/backend/internal/notation"
	"github.com/hassaku63/chord-rambler/backend/internal/progression"
	"github.com/hassaku63/chord-rambler/backend/internal/query"
	"github.com/hassaku63/chord-rambler/backend/internal/reading"
	"github.com/hassaku63/chord-rambler/backend/internal/text"
)

func parse(t *testing.T, s string) material.Chord {
	t.Helper()
	c, err := notation.ParseChord(s)
	if err != nil {
		t.Fatal(err)
	}
	return c
}

// progressionOf is a progression in the key of one bar of each chord.
func progressionOf(t *testing.T, key material.Scale, chords ...material.Chord) progression.Progression {
	t.Helper()
	p := progression.New(key, progression.Meter{})
	for _, c := range chords {
		s, err := progression.NewSlot(progression.ChordOf(c), 4)
		if err != nil {
			t.Fatal(err)
		}
		if p, err = p.Append(s); err != nil {
			t.Fatal(err)
		}
	}
	return p
}

// candidatesAfter returns the candidates for one bar after one bar of each
// chord in C.
func candidatesAfter(t *testing.T, chords ...string) []query.CandidateGroup {
	t.Helper()
	cs := make([]material.Chord, 0, len(chords))
	for _, s := range chords {
		cs = append(cs, parse(t, s))
	}
	return candidatesOf(t, progressionOf(t, major(t, "C"), cs...))
}

func candidatesOf(t *testing.T, p progression.Progression) []query.CandidateGroup {
	t.Helper()
	cat, err := catalog.LoadFunctionTransitions()
	if err != nil {
		t.Fatal(err)
	}
	groups, err := query.NextCandidates(p, 4, cat)
	if err != nil {
		t.Fatal(err)
	}
	return groups
}

// find returns the candidate of the Roman numeral.
func find(t *testing.T, groups []query.CandidateGroup, numeral string) query.Candidate {
	t.Helper()
	for _, g := range groups {
		for _, c := range g.Candidates {
			if s, err := notation.FormatRoman(c.Position); err == nil && s == numeral {
				return c
			}
		}
	}
	t.Fatalf("no candidate %s", numeral)
	return query.Candidate{}
}

func texts(ss []text.Sentence) []string {
	out := make([]string, 0, len(ss))
	for _, s := range ss {
		out = append(out, s.Text)
	}
	return out
}

func TestMechanismExamples(t *testing.T) {
	tests := []struct {
		name    string
		after   []string
		numeral string
		want    []string
	}{
		{
			// The last slot of a full phrase: every label, in the order of
			// the kind, the resolution, the cadence, the root motion, the
			// common tones and the preference.
			name: "C after C F G7", after: []string{"C", "F", "G7"}, numeral: "I",
			want: []string{
				"ダイアトニックの和音で、トニックとして働き、落ち着く。",
				"前の和音が期待した先へ進み、この動きを解決と呼ぶ。",
				"フレーズの終わりのこの動きを、正格終止と呼ぶ。",
				"前の和音から、根音が完全 4 度上へ動く。",
				"前の和音との共通音が 1 つある。",
				"クラシックでは、D から T への動きはよく使われる。",
			},
		},
		{
			name: "Am after C F G7", after: []string{"C", "F", "G7"}, numeral: "vi",
			want: []string{
				"ダイアトニックの和音で、トニックとして働き、落ち着く。",
				"前の和音が期待した先と違う和音へ進み、この動きを変則と呼ぶ。",
				"フレーズの終わりのこの動きを、偽終止と呼ぶ。",
				"前の和音から、根音が長 2 度上へ動く。",
				"前の和音との共通音はない。",
				"クラシックでは、D から T への動きはよく使われる。",
			},
		},
		{
			name: "G after C", after: []string{"C"}, numeral: "V",
			want: []string{
				"ダイアトニックの和音で、ドミナントとして働き、トニックへ向かう緊張を作る。",
				"前の和音から、根音が完全 5 度上へ動く。",
				"前の和音との共通音が 1 つある。",
				"クラシックでは、T から D への動きはより少ない。",
			},
		},
		{
			name: "Dm after C", after: []string{"C"}, numeral: "ii",
			want: []string{
				"ダイアトニックの和音で、サブドミナントとして働き、動き出す。",
				"前の和音から、根音が長 2 度上へ動く。",
				"前の和音との共通音はない。",
				"クラシックでは、T から S への動きはよく使われる。",
			},
		},
		{
			// The same root; no preference from T to T is stated.
			name: "Cmaj7 after C", after: []string{"C"}, numeral: "Imaj7",
			want: []string{
				"ダイアトニックの和音で、トニックとして働き、落ち着く。",
				"根音は前の和音と同じ。",
				"前の和音との共通音が 3 つある。",
			},
		},
		{
			name: "A7 after C", after: []string{"C"}, numeral: "V7/ii",
			want: []string{
				"Dm（ii）へ向かうドミナントで、セカンダリー・ドミナントと呼ぶ。",
				"前の和音から、根音が長 6 度上へ動く。",
				"前の和音との共通音が 2 つある。",
			},
		},
		{
			name: "E♭ after C", after: []string{"C"}, numeral: "♭III",
			want: []string{
				"同主短調から借りた和音で、借用和音と呼ぶ。",
				"前の和音から、根音が短 3 度上へ動く。",
				"前の和音との共通音が 1 つある。",
			},
		},
		{
			// Nothing before: the reading alone.
			name: "F first", numeral: "IV",
			want: []string{"ダイアトニックの和音で、サブドミナントとして働き、動き出す。"},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			c := find(t, candidatesAfter(t, tt.after...), tt.numeral)
			if got := texts(text.Mechanism(c)); !slices.Equal(got, tt.want) {
				t.Errorf("\n got %q\nwant %q", got, tt.want)
			}
		})
	}
}

func TestMechanismBases(t *testing.T) {
	c := find(t, candidatesAfter(t, "C", "F", "G7"), "I")
	var got []query.Basis
	for _, s := range text.Mechanism(c) {
		got = append(got, s.Basis)
	}
	want := []query.Basis{query.School, query.School, query.School, query.Computation, query.Computation, query.Convention}
	if !slices.Equal(got, want) {
		t.Errorf("got %v, want %v", got, want)
	}
}

// The target is named in the key, by its chord name and its Roman numeral.
func TestSecondaryDominantNamesTheTargetInTheKey(t *testing.T) {
	c := find(t, candidatesOf(t, progressionOf(t, major(t, "F♯"))), "V/iii")
	s, ok := text.Reading(c.Reading)
	want := "A♯m（iii）へ向かうドミナントで、セカンダリー・ドミナントと呼ぶ。"
	if !ok || s.Text != want {
		t.Errorf("got %q, %v; want %q", s.Text, ok, want)
	}
}

// In C, B♭maj7 is borrowed from the Dorian and the Mixolydian, not the parallel
// minor; B♭7 (♭VII7) is from the parallel minor (the error of the sketch on
// #196, kept fixed).
func TestBorrowedFrom(t *testing.T) {
	key := major(t, "C")
	tests := []struct {
		chord, want string
	}{
		{"B♭maj7", "ドリアン、ミクソリディアンから借りた和音で、借用和音と呼ぶ。"},
		{"B♭7", "同主短調から借りた和音で、借用和音と呼ぶ。"},
	}
	for _, tt := range tests {
		r, err := reading.ReadChord(parse(t, tt.chord), key)
		if err != nil {
			t.Fatal(err)
		}
		s, ok := text.Reading(query.ReadingLabel{Main: r.Main})
		if !ok || s.Text != tt.want {
			t.Errorf("%s: got %q, %v; want %q", tt.chord, s.Text, ok, tt.want)
		}
	}
	c := find(t, candidatesAfter(t, "C"), "♭VII7")
	if s, _ := text.Reading(c.Reading); !strings.HasPrefix(s.Text, "同主短調から") {
		t.Errorf("candidate ♭VII7: %q", s.Text)
	}
}

func TestFactsOnlyHasNoName(t *testing.T) {
	r, err := reading.ReadChord(parse(t, "B♯"), major(t, "C"))
	if err != nil {
		t.Fatal(err)
	}
	if s, ok := text.Reading(query.ReadingLabel{Main: r.Main}); ok {
		t.Errorf("B♯ in C: %q", s.Text)
	}
}
