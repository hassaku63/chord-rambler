package text_test

import (
	"slices"
	"testing"

	"github.com/hassaku63/chord-rambler/backend/internal/query"
	"github.com/hassaku63/chord-rambler/backend/internal/reading"
	"github.com/hassaku63/chord-rambler/backend/internal/text"
)

// labelsOf reads the chord in C as a variation is read: its members, its
// reading, its tension cautions and its notes outside the key.
func labelsOf(t *testing.T, chord string) text.ChordLabels {
	t.Helper()
	key := major(t, "C")
	c := parse(t, chord)
	r, err := reading.ReadChord(c, key)
	if err != nil {
		t.Fatal(err)
	}
	cautions, err := reading.TensionCautions(c, key)
	if err != nil {
		t.Fatal(err)
	}
	return text.ChordLabels{
		Chord:    c,
		Members:  query.MembersLabel{Notes: c.Notes()},
		Reading:  query.ReadingLabel{Main: r.Main},
		Cautions: query.CautionsLabel{Cautions: cautions},
		OutOfKey: query.OutOfKey(c, key),
	}
}

func TestChordMechanismExamples(t *testing.T) {
	tests := []struct {
		chord      string
		resolution *query.ResolutionLabel
		cadence    *query.CadenceLabel
		want       []string
	}{
		{chord: "Dm", want: []string{"ダイアトニックの和音で、サブドミナントとして働き、動き出す。"}},
		{
			// The 11 of G7(11) is a half step above its third (theory-conventions, 5).
			chord:      "G7(11)",
			resolution: &query.ResolutionLabel{Resolution: reading.NoResolution},
			cadence:    &query.CadenceLabel{Cadence: reading.HalfCadence},
			want: []string{
				"ダイアトニックの和音で、ドミナントとして働き、トニックへ向かう緊張を作る。",
				"フレーズの終わりのこの動きを、半終止と呼ぶ。",
				"C は B の半音上にあり、重ねると濁りやすい。",
			},
		},
		{
			chord:      "Fm",
			resolution: &query.ResolutionLabel{Resolution: reading.ResolutionIrregular},
			cadence:    &query.CadenceLabel{Cadence: reading.NoCadence},
			want: []string{
				"同主短調から借りた和音で、借用和音と呼ぶ。",
				"前の和音が期待した先と違う和音へ進み、この動きを変則と呼ぶ。",
				"A♭ は調の外の音。",
			},
		},
		{
			chord: "D7(♭9)",
			want: []string{
				"G（V）へ向かうドミナントで、セカンダリー・ドミナントと呼ぶ。",
				"F♯・E♭ は調の外の音。",
			},
		},
		// A chord read as facts only gets no name: its members take the place.
		{chord: "B♯", want: []string{"B♯・D𝄪・F𝄪 でできている。", "B♯・D𝄪・F𝄪 は調の外の音。"}},
	}
	for _, tt := range tests {
		l := labelsOf(t, tt.chord)
		l.Resolution, l.Cadence = tt.resolution, tt.cadence
		if got := texts(text.ChordMechanism(l)); !slices.Equal(got, tt.want) {
			t.Errorf("%s: got %q, want %q", tt.chord, got, tt.want)
		}
	}
}

// Each sentence of a chord has the basis of its label and the fact it states.
func TestChordMechanismBases(t *testing.T) {
	l := labelsOf(t, "D7(11)")
	l.Resolution = &query.ResolutionLabel{Resolution: reading.ResolutionExpected}
	l.Cadence = &query.CadenceLabel{Cadence: reading.AuthenticCadence}
	type basisFact struct {
		basis query.Basis
		fact  text.Fact
	}
	var got []basisFact
	for _, s := range text.ChordMechanism(l) {
		got = append(got, basisFact{s.Basis, s.Fact})
		for _, p := range checkSentence(s) {
			t.Errorf("%q: %s", s.Text, p)
		}
	}
	want := []basisFact{
		{query.School, text.ReadingFact},
		{query.School, text.ResolutionFact},
		{query.School, text.CadenceFact},
		{query.School, text.CautionFact},
		{query.Computation, text.OutOfKeyFact},
	}
	if !slices.Equal(got, want) {
		t.Errorf("got %v, want %v", got, want)
	}
}

// No caution gives no sentence, so nothing says the chord does not sound muddy;
// no notes outside the key and no members give none either.
func TestEmptyLabelsGiveNoSentence(t *testing.T) {
	c := parse(t, "C")
	if got := text.Cautions(c, query.CautionsLabel{}); len(got) != 0 {
		t.Errorf("no caution gave %q", texts(got))
	}
	if s, ok := text.OutOfKey(query.OutOfKeyLabel{}); ok {
		t.Errorf("no notes outside the key gave %q", s.Text)
	}
	if s, ok := text.Members(query.MembersLabel{}); ok {
		t.Errorf("no members gave %q", s.Text)
	}
	for _, chord := range []string{"C", "Cmaj7(9)", "Dm7(9)"} {
		for _, s := range text.ChordMechanism(labelsOf(t, chord)) {
			if s.Fact == text.CautionFact {
				t.Errorf("%s has no caution, but says %q", chord, s.Text)
			}
		}
	}
}
