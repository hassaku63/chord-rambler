package httpapi_test

import (
	"encoding/json"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"testing"
)

type sentenceJSON struct {
	Basis string `json:"basis"`
	Text  string `json:"text"`
}

type impressionJSON struct {
	Basis  string `json:"basis"`
	Text   string `json:"text"`
	Style  string `json:"style"`
	Source struct {
		URL   string `json:"url"`
		Title string `json:"title"`
	} `json:"source"`
}

type explained struct {
	Chord struct {
		Name string `json:"name"`
	} `json:"chord"`
	Roman struct {
		Numeral string `json:"numeral"`
	} `json:"roman"`
	Cadence *struct {
		Cadence string `json:"cadence"`
	} `json:"cadence"`
	Explanation struct {
		Mechanism  []sentenceJSON   `json:"mechanism"`
		Impression []impressionJSON `json:"impression"`
	} `json:"explanation"`
}

// nextCandidates returns every candidate for the slot after the chords, in
// the key.
func nextCandidates(t *testing.T, key string, chords []string) []explained {
	t.Helper()
	rec := post(t, nextCandidatesPath, fmt.Sprintf(`{"progression": %s, "beats": 4}`, progressionJSON(key, chords)))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d\n%s", rec.Code, rec.Body)
	}
	body := decode[struct {
		Groups []struct {
			Candidates []explained `json:"candidates"`
		} `json:"groups"`
	}](t, rec)
	var out []explained
	for _, g := range body.Groups {
		out = append(out, g.Candidates...)
	}
	return out
}

func progressionJSON(key string, chords []string) string {
	slots := make([]map[string]any, 0, len(chords))
	for _, c := range chords {
		slots = append(slots, map[string]any{"chord": c, "beats": 4})
	}
	b, err := json.Marshal(map[string]any{"key": key, "slots": slots})
	if err != nil {
		panic(err)
	}
	return string(b)
}

// school keeps the sentences of the school: those of the kind, the
// resolution, the cadence and the tension cautions.
func school(ss []sentenceJSON) []sentenceJSON {
	var out []sentenceJSON
	for _, s := range ss {
		if s.Basis == "school" {
			out = append(out, s)
		}
	}
	return out
}

// In each of the twelve major keys, a slot of the readings that holds a
// candidate says what the candidate says of the same labels: the kind, the
// resolution from the chord before and the cadence (the candidates have no
// tension, so no caution). Every slot with a chord has a mechanism. The chords
// before are I, a subdominant and a dominant, so that the dominant resolves to
// the last slot, as expected or not, and the last slot ends a full phrase.
func TestASlotIsExplainedAsTheCandidateIs(t *testing.T) {
	said := map[string]int{}
	for _, key := range []string{"C", "G", "D", "A", "E", "B", "F♯", "D♭", "A♭", "E♭", "B♭", "F"} {
		first := nextCandidates(t, key, nil)
		before := []string{first[0].Chord.Name, saying(t, first, "サブドミナントとして"), saying(t, first, "トニックへ向かう緊張")}
		for _, c := range nextCandidates(t, key, before) {
			chords := append(slices.Clone(before), c.Chord.Name)
			rec := postReadings(t, progressionJSON(key, chords))
			if rec.Code != http.StatusOK {
				t.Fatalf("status = %d\n%s", rec.Code, rec.Body)
			}
			body := decode[struct {
				Slots []explained `json:"slots"`
			}](t, rec)
			for i, s := range body.Slots {
				if len(s.Explanation.Mechanism) == 0 {
					t.Errorf("%s major, %q: slot %d has no mechanism", key, chords, i)
				}
			}
			got, want := school(body.Slots[3].Explanation.Mechanism), school(c.Explanation.Mechanism)
			if !slices.Equal(got, want) {
				t.Errorf("%s major, %q: the slot says %v, the candidate %v", key, chords, got, want)
			}
			for _, s := range got {
				for _, word := range []string{"解決と呼ぶ", "変則と呼ぶ", "終止と呼ぶ"} {
					if strings.Contains(s.Text, word) {
						said[word]++
					}
				}
			}
		}
	}
	// The comparison reaches the resolution and the cadence, not only the kind.
	for _, word := range []string{"解決と呼ぶ", "変則と呼ぶ", "終止と呼ぶ"} {
		if said[word] == 0 {
			t.Errorf("no slot says %s", word)
		}
	}
}

// saying returns the name of the first candidate whose mechanism begins with a
// sentence that has the words.
func saying(t *testing.T, cs []explained, words string) string {
	t.Helper()
	for _, c := range cs {
		if m := c.Explanation.Mechanism; len(m) > 0 && strings.Contains(m[0].Text, words) {
			return c.Chord.Name
		}
	}
	t.Fatalf("no candidate says %s", words)
	return ""
}

// impressionOf are the impressions of the catalogue (#388), by the contract's
// identifier of the cadence.
var impressionOf = map[string]string{
	"authentic": "クラシックでは、正格終止は、終わったと感じられやすい。",
	"half":      "クラシックでは、半終止は、まだ終わっていないと感じられやすい。",
	"plagal":    "クラシックでは、変格終止は、厳かで宗教的に感じられやすい。",
}

// In each of the twelve major keys, a candidate and the slot that holds it
// have an impression only when they make one of the three cadences of the
// catalogue, and then the one of that cadence, with its style and its
// source; any other cadence (deceptive, none) and no cadence have none. The
// chords before end in a dominant and in IV, so that the last slot ends a
// full phrase with each of the three.
func TestImpressionsOnlyAtTheCadencesOfTheCatalogue(t *testing.T) {
	reached := map[string]int{}
	for _, key := range []string{"C", "G", "D", "A", "E", "B", "F♯", "D♭", "A♭", "E♭", "B♭", "F"} {
		first := nextCandidates(t, key, nil)
		tonic, sub, dom := first[0].Chord.Name, numeral(t, first, "IV"), numeral(t, first, "V")
		for _, c := range first {
			if len(c.Explanation.Impression) != 0 {
				t.Errorf("%s major, %s with no chord before: %v", key, c.Chord.Name, c.Explanation.Impression)
			}
		}
		for _, before := range [][]string{{tonic, sub, dom}, {tonic, dom, sub}} {
			for _, c := range nextCandidates(t, key, before) {
				chords := append(slices.Clone(before), c.Chord.Name)
				at := fmt.Sprintf("%s major, %q", key, chords)
				cadence := ""
				if c.Cadence != nil {
					cadence = c.Cadence.Cadence
				}
				checkImpressions(t, at+", the candidate", cadence, c.Explanation.Impression)
				rec := postReadings(t, progressionJSON(key, chords))
				if rec.Code != http.StatusOK {
					t.Fatalf("status = %d\n%s", rec.Code, rec.Body)
				}
				slot := decode[struct {
					Slots []explained `json:"slots"`
				}](t, rec).Slots[3]
				if slot.Cadence == nil || slot.Cadence.Cadence != cadenceOrNone(cadence) {
					t.Errorf("%s: the slot's cadence is %v, the candidate's %q", at, slot.Cadence, cadence)
				}
				checkImpressions(t, at+", the slot", cadence, slot.Explanation.Impression)
				reached[cadence]++
			}
		}
	}
	for cadence := range impressionOf {
		if reached[cadence] == 0 {
			t.Errorf("no candidate makes the %s cadence", cadence)
		}
	}
	if reached["deceptive"] == 0 {
		t.Error("no candidate makes the deceptive cadence")
	}
}

// checkImpressions checks the impressions of a chord that makes the cadence
// ("" for none).
func checkImpressions(t *testing.T, at, cadence string, got []impressionJSON) {
	t.Helper()
	want, ok := impressionOf[cadence]
	if !ok {
		if len(got) != 0 {
			t.Errorf("%s (cadence %q): %v, want none", at, cadence, got)
		}
		return
	}
	if len(got) != 1 {
		t.Fatalf("%s (cadence %q): %v, want one", at, cadence, got)
	}
	i := got[0]
	if i.Text != want || i.Basis != "association" || i.Style != "classical" ||
		!strings.HasPrefix(i.Source.URL, "https://") || i.Source.Title == "" {
		t.Errorf("%s: %+v, want %q", at, i, want)
	}
}

// cadenceOrNone is the cadence of a slot: a slot always has one, none when the
// candidate's is absent.
func cadenceOrNone(c string) string {
	if c == "" {
		return "none"
	}
	return c
}

// numeral returns the name of the candidate with the Roman numeral.
func numeral(t *testing.T, cs []explained, n string) string {
	t.Helper()
	for _, c := range cs {
		if c.Roman.Numeral == n {
			return c.Chord.Name
		}
	}
	t.Fatalf("no candidate is %s", n)
	return ""
}
