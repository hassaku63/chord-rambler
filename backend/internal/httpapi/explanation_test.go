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

type explained struct {
	Chord struct {
		Name string `json:"name"`
	} `json:"chord"`
	Explanation struct {
		Mechanism []sentenceJSON `json:"mechanism"`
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
