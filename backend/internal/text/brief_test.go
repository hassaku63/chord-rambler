package text_test

import (
	"testing"

	"github.com/hassaku63/chord-rambler/backend/internal/material"
	"github.com/hassaku63/chord-rambler/backend/internal/query"
	"github.com/hassaku63/chord-rambler/backend/internal/reading"
	"github.com/hassaku63/chord-rambler/backend/internal/text"
)

// checkBriefOf fails the test for a brief that is wrong, or that is not of the
// label (its fact and its basis).
func checkBriefOf(t *testing.T, label any, fact text.Fact, basis query.Basis, b text.Sentence) {
	t.Helper()
	for _, p := range checkBrief(b) {
		t.Errorf("%+v: %q: %s", label, b.Text, p)
	}
	if b.Fact != fact || b.Basis != basis {
		t.Errorf("%+v: %q is of fact %v and basis %v, want %v and %v", label, b.Text, b.Fact, b.Basis, fact, basis)
	}
}

// The owner's examples on #204 (after C; and C after G7 at the end of a
// phrase), and one for each rule of the order the examples do not reach.
func TestBriefExamples(t *testing.T) {
	tests := []struct {
		name    string
		after   []string
		numeral string
		want    string
		fact    text.Fact
	}{
		{name: "Dm after C", after: []string{"C"}, numeral: "ii", want: "動き出す（サブドミナント）", fact: text.ReadingFact},
		{name: "Em after C", after: []string{"C"}, numeral: "iii", want: "落ち着く（トニック）", fact: text.ReadingFact},
		{name: "G after C", after: []string{"C"}, numeral: "V", want: "トニックへ向かう緊張を作る", fact: text.ReadingFact},
		{name: "A after C", after: []string{"C"}, numeral: "V/ii", want: "Dm へ向かうドミナント", fact: text.ReadingFact},
		{name: "E♭ after C", after: []string{"C"}, numeral: "♭III", want: "同主短調から借りた和音", fact: text.ReadingFact},
		// The cadence comes before the expected resolution and the kind.
		{name: "C after C F G7", after: []string{"C", "F", "G7"}, numeral: "I", want: "正格終止", fact: text.CadenceFact},
		{name: "G after C Am F", after: []string{"C", "Am", "F"}, numeral: "V", want: "半終止", fact: text.CadenceFact},
		{name: "C after C Dm F", after: []string{"C", "Dm", "F"}, numeral: "I", want: "変格終止", fact: text.CadenceFact},
		// A deceptive cadence and an irregular resolution are not a brief.
		{name: "Am after C F G7", after: []string{"C", "F", "G7"}, numeral: "vi", want: "落ち着く（トニック）", fact: text.ReadingFact},
		// The expected resolution, not at the end of a phrase.
		{name: "C after G7", after: []string{"G7"}, numeral: "I", want: "前の和音が解決する先", fact: text.ResolutionFact},
		{name: "Dm after A7", after: []string{"A7"}, numeral: "ii", want: "前の和音が解決する先", fact: text.ResolutionFact},
		// Nothing before: the kind.
		{name: "F first", numeral: "IV", want: "動き出す（サブドミナント）", fact: text.ReadingFact},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			c := find(t, candidatesAfter(t, tt.after...), tt.numeral)
			b, ok := text.Brief(c)
			if !ok || b.Text != tt.want {
				t.Fatalf("got %q, %v; want %q", b.Text, ok, tt.want)
			}
			if b.Fact != tt.fact || b.Basis != query.School {
				t.Errorf("fact %v, basis %v; want %v, %v", b.Fact, b.Basis, tt.fact, query.School)
			}
		})
	}
}

// A chord placed by its name gets the brief of its reading as well: B♭maj7 in
// C is borrowed from the Dorian and the Mixolydian, and B♯ is read as facts
// only, so its brief is its members (定義).
func TestBriefOfAChordByName(t *testing.T) {
	key := major(t, "C")
	tests := []struct {
		chord, want string
		fact        text.Fact
		basis       query.Basis
	}{
		{"B♭maj7", "ドリアン、ミクソリディアンから借りた和音", text.ReadingFact, query.School},
		{"B♯", "B♯・D𝄪・F𝄪 でできている", text.MembersFact, query.Definition},
	}
	for _, tt := range tests {
		ch := parse(t, tt.chord)
		r, err := reading.ReadChord(ch, key)
		if err != nil {
			t.Fatal(err)
		}
		c := query.Candidate{
			Chord:   ch,
			Members: query.MembersLabel{Notes: ch.Notes()},
			Reading: query.ReadingLabel{Main: r.Main},
		}
		b, ok := text.Brief(c)
		if !ok || b.Text != tt.want {
			t.Errorf("%s: got %q, %v; want %q", tt.chord, b.Text, ok, tt.want)
			continue
		}
		checkBriefOf(t, tt.chord, tt.fact, tt.basis, b)
	}
}

// Every value of the cadence and the resolution, with no other label, gives a
// brief exactly when the order of the brief takes it: the authentic, the
// plagal and the half cadence, and the expected resolution. No members give
// none.
func TestBriefOfEveryLabelValue(t *testing.T) {
	valid := values("Cadence", reading.NoCadence)
	for _, v := range withInvalid(valid) {
		l := query.CadenceLabel{Cadence: v}
		b, ok := text.Brief(query.Candidate{Cadence: &l})
		says := v == reading.AuthenticCadence || v == reading.PlagalCadence || v == reading.HalfCadence
		if ok != says {
			t.Errorf("%v: brief %v, want %v", v, ok, says)
		}
		if ok {
			checkBriefOf(t, l, text.CadenceFact, l.Basis(), b)
		}
	}
	for _, v := range withInvalid(values("Resolution", reading.NoResolution)) {
		l := query.ResolutionLabel{Resolution: v}
		b, ok := text.Brief(query.Candidate{Resolution: &l})
		if says := v == reading.ResolutionExpected; ok != says {
			t.Errorf("%v: brief %v, want %v", v, ok, says)
		}
		if ok {
			checkBriefOf(t, l, text.ResolutionFact, l.Basis(), b)
		}
	}
	if b, ok := text.Brief(query.Candidate{}); ok {
		t.Errorf("no labels gave %q", b.Text)
	}
	cNote, err := material.NewNoteName(material.C, 0)
	if err != nil {
		t.Fatal(err)
	}
	l := query.MembersLabel{Notes: []material.NoteName{cNote}}
	if b, ok := text.Brief(query.Candidate{Members: l}); !ok || b.Text != "C でできている" {
		t.Errorf("one member: got %q, %v", b.Text, ok)
	}
}

// For every candidate of the enumerated progressions, there is a brief, and
// the fact it states is one the mechanism states, with the same basis
// (docs/architecture/explanations.md, "止め方" 5).
func TestBriefIsAFactOfTheMechanism(t *testing.T) {
	forEveryCandidate(t, func(at string, c query.Candidate) {
		b, ok := text.Brief(c)
		if !ok {
			t.Errorf("%s: %v has no brief", at, c.Position)
			return
		}
		for _, p := range checkBrief(b) {
			t.Errorf("%s: %q: %s", at, b.Text, p)
		}
		for _, s := range text.Mechanism(c) {
			if s.Fact == b.Fact {
				if s.Basis != b.Basis {
					t.Errorf("%s: %q is of basis %v, the mechanism %q of %v", at, b.Text, b.Basis, s.Text, s.Basis)
				}
				return
			}
		}
		t.Errorf("%s: %v: the brief %q (fact %v) is not in the mechanism %q", at, c.Position, b.Text, b.Fact, texts(text.Mechanism(c)))
	})
}
