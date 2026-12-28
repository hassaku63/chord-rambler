package text_test

import (
	"slices"
	"strings"
	"testing"

	"github.com/hassaku63/chord-rambler/backend/internal/catalog"
	"github.com/hassaku63/chord-rambler/backend/internal/query"
	"github.com/hassaku63/chord-rambler/backend/internal/reading"
	"github.com/hassaku63/chord-rambler/backend/internal/text"
)

func associations(t *testing.T) catalog.Associations {
	t.Helper()
	as, err := catalog.LoadAssociations()
	if err != nil {
		t.Fatal(err)
	}
	return as
}

// The three cadences of the catalogue give one impression each, said as a
// tendency within classical music, with the entry's source; the others, and
// no label, give none.
func TestImpressionsOfEveryCadence(t *testing.T) {
	as := associations(t)
	want := map[reading.Cadence]string{
		reading.AuthenticCadence: "クラシックでは、正格終止は、終わったと感じられやすい。",
		reading.HalfCadence:      "クラシックでは、半終止は、まだ終わっていないと感じられやすい。",
		reading.PlagalCadence:    "クラシックでは、変格終止は、厳かで宗教的に感じられやすい。",
	}
	if got := text.Impressions(nil, as); len(got) != 0 {
		t.Errorf("no label gave %v", got)
	}
	for _, c := range withInvalid(values("Cadence", reading.NoCadence)) {
		l := query.CadenceLabel{Cadence: c}
		got := text.Impressions(&l, as)
		w, ok := want[c]
		if !ok {
			if len(got) != 0 {
				t.Errorf("%v gave %v", c, got)
			}
			continue
		}
		if len(got) != 1 || got[0].Text != w {
			t.Fatalf("%v: got %+v, want %q", c, got, w)
		}
		i := got[0]
		if i.Basis != query.Association || i.Style != catalog.Classical || i.Source.Title == "" {
			t.Errorf("%v: %+v", c, i)
		}
		for _, p := range checkSentence(i.Sentence) {
			t.Errorf("%q: %s", i.Text, p)
		}
	}
}

// The words of a style and of a source come only from the entry: the
// impressions of an empty catalogue are none, so the type writes none of its
// own.
func TestImpressionsComeOnlyFromTheCatalogue(t *testing.T) {
	l := query.CadenceLabel{Cadence: reading.AuthenticCadence}
	if got := text.Impressions(&l, catalog.Associations{}); len(got) != 0 {
		t.Errorf("an empty catalogue gave %v", got)
	}
	as := associations(t)
	for _, e := range as.ForCadence(reading.AuthenticCadence) {
		for _, i := range text.Impressions(&l, as) {
			if strings.Contains(i.Text, e.Source.Title) || strings.Contains(i.Text, e.Source.URL) {
				t.Errorf("%q names its source", i.Text)
			}
		}
	}
	if got := texts(sentencesOf(text.Impressions(&l, as))); !slices.Equal(got, []string{"クラシックでは、正格終止は、終わったと感じられやすい。"}) {
		t.Errorf("got %q", got)
	}
}

func sentencesOf(is []text.Impression) []text.Sentence {
	out := make([]text.Sentence, 0, len(is))
	for _, i := range is {
		out = append(out, i.Sentence)
	}
	return out
}
