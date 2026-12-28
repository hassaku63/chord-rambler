package catalog

import (
	_ "embed" // the catalogue is embedded in the binary
	"fmt"
	"strings"

	"github.com/hassaku63/chord-rambler/backend/internal/reading"
)

// AssociationEntry is one entry of the catalogue of associations: the
// impression a source links to a harmonic means, within the style the source
// limits it to (docs/architecture/explanations.md: an impression is said only
// from an entry with a source). The means is a cadence, for now.
type AssociationEntry struct {
	Cadence reading.Cadence
	// Impression is a short phrase in the words of this catalogue, not those
	// of the source, which is never copied (#385). It is what comes before
	// 「感じられやすい」, its particle included: 「終わったと」, 「厳かで宗教的に」.
	Impression string
	Grounds    Grounds
	Source     Source
}

// Associations is the catalogue of associations. Its zero value holds no
// entries.
type Associations struct {
	entries []AssociationEntry
}

// ForCadence returns the entries for the cadence, in the order of the
// catalogue. None for any cadence without one, NoCadence included.
func (c Associations) ForCadence(cadence reading.Cadence) []AssociationEntry {
	var out []AssociationEntry
	for _, e := range c.entries {
		if e.Cadence == cadence {
			out = append(out, e)
		}
	}
	return out
}

//go:embed associations.json
var associationsJSON []byte

// LoadAssociations parses and checks the catalogue embedded in the binary.
func LoadAssociations() (Associations, error) {
	return ParseAssociations(associationsJSON)
}

// cadenceWords are the cadences a means names.
var cadenceWords = map[string]reading.Cadence{
	"authentic": reading.AuthenticCadence,
	"half":      reading.HalfCadence,
	"plagal":    reading.PlagalCadence,
	"deceptive": reading.DeceptiveCadence,
}

type associationsDoc struct {
	Associations []struct {
		Means *struct {
			Cadence string `json:"cadence"`
		} `json:"means"`
		Impression string `json:"impression"`
		Grounds    string `json:"grounds"`
		Source     *struct {
			sourceDoc
			Title string `json:"title"`
		} `json:"source"`
	} `json:"associations"`
}

// associationsNames are the names of the members of the document.
var associationsNames = []string{
	"associations", "means", "cadence", "impression", "grounds",
	"source", "url", "title", "version", "style",
}

// ParseAssociations parses a catalogue of associations and checks it: every
// entry names a known cadence, an impression, the grounds association and a
// source with an address, a title, a version (the date it was read, for a web
// page) and a known style; no two entries share a means and a style. Names of
// members are matched exactly. Every error wraps ErrInvalid, and only
// ErrInvalid.
func ParseAssociations(data []byte) (Associations, error) {
	out, err := parseAssociations(data)
	if err != nil {
		return Associations{}, fmt.Errorf("%w: associations: %v", ErrInvalid, err)
	}
	return out, nil
}

func parseAssociations(data []byte) (Associations, error) {
	var doc associationsDoc
	if err := decodeStrict(data, &doc, associationsNames...); err != nil {
		return Associations{}, err
	}
	type key struct {
		cadence reading.Cadence
		style   Style
	}
	seen := map[key]bool{}
	var out Associations
	for n, e := range doc.Associations {
		if e.Means == nil {
			return Associations{}, fmt.Errorf("entry %d: no means", n)
		}
		cadence, ok := cadenceWords[e.Means.Cadence]
		if !ok {
			return Associations{}, fmt.Errorf("entry %d: unknown cadence %q", n, e.Means.Cadence)
		}
		if !endsInAParticle(e.Impression) {
			return Associations{}, fmt.Errorf("entry %d: the impression %q is not a phrase that ends in と or に", n, e.Impression)
		}
		if e.Grounds != "association" {
			return Associations{}, fmt.Errorf("entry %d: unknown grounds %q", n, e.Grounds)
		}
		if e.Source == nil {
			return Associations{}, fmt.Errorf("entry %d: no source", n)
		}
		if strings.TrimSpace(e.Source.Title) == "" {
			return Associations{}, fmt.Errorf("entry %d: the source needs a title", n)
		}
		source, err := parseSource(&e.Source.sourceDoc)
		if err != nil {
			return Associations{}, fmt.Errorf("entry %d: %w", n, err)
		}
		source.Title = e.Source.Title
		k := key{cadence, source.Style}
		if seen[k] {
			return Associations{}, fmt.Errorf("entry %d: the cadence %q appears twice for one style", n, e.Means.Cadence)
		}
		seen[k] = true
		out.entries = append(out.entries, AssociationEntry{
			Cadence: cadence, Impression: e.Impression, Grounds: Association, Source: source,
		})
	}
	return out, nil
}

// endsInAParticle tells whether the impression is a phrase followed by the
// particle that joins it to 「感じられやすい」: 「終わったと」, 「宗教的に」.
func endsInAParticle(impression string) bool {
	phrase, ok := strings.CutSuffix(impression, "と")
	if !ok {
		phrase, ok = strings.CutSuffix(impression, "に")
	}
	return ok && strings.TrimSpace(phrase) != ""
}
