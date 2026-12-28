package text

import (
	"github.com/hassaku63/chord-rambler/backend/internal/catalog"
	"github.com/hassaku63/chord-rambler/backend/internal/query"
)

// Impression is a sentence of the expected impression (連想), apart from the
// mechanism (docs/architecture/explanations.md: the two are shown apart), with
// the style and the source of the entry it is made from.
type Impression struct {
	Sentence
	Style  catalog.Style
	Source catalog.Source
}

// Impressions returns one sentence for each entry of the catalogue for the
// cadence of the label, as a tendency within the entry's style:
// 「クラシックでは、正格終止は、終わったと感じられやすい。」. The style and the
// impression come from the entry; no word of a style or a source is written
// here. No label, a cadence with no entry, or an entry whose style or cadence
// has no word gives none.
func Impressions(l *query.CadenceLabel, as catalog.Associations) []Impression {
	if l == nil {
		return nil
	}
	name, ok := cadenceWord(l.Cadence)
	if !ok {
		return nil
	}
	var out []Impression
	for _, e := range as.ForCadence(l.Cadence) {
		style, ok := styleWord(e.Source.Style)
		if !ok || e.Grounds != catalog.Association {
			continue
		}
		out = append(out, Impression{
			Sentence: Sentence{
				Text:  style + "では、" + name + "は、" + e.Impression + "感じられやすい。",
				Basis: query.Association,
				Fact:  CadenceFact,
			},
			Style:  e.Source.Style,
			Source: e.Source,
		})
	}
	return out
}
