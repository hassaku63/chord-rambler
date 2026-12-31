package httpapi_test

import (
	"bufio"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"regexp"
	"slices"
	"strings"
	"sync"
	"testing"
	"unicode"

	"github.com/hassaku63/chord-rambler/backend/internal/httpapi"
	"github.com/hassaku63/chord-rambler/backend/internal/notation"
)

// glossaryPath is where the glossary lives relative to this package.
const glossaryPath = "../../../docs/glossary.md"

// theoryWords are the words of music theory the sentences of the candidates
// say (誤り 4 in docs/architecture/explanations.md), each with the row of
// docs/glossary.md that defines it: the word is the term of that row, or is
// said in it (the qualities of an interval in 音程の種類, the work of a
// function in the row of the function, its mark in 機能).
var theoryWords = []struct{ word, row string }{
	{"ダイアトニック", "ダイアトニック"},
	{"トニック", "トニック"},
	{"サブドミナント", "サブドミナント"},
	{"ドミナント", "ドミナント"},
	{"セカンダリー・ドミナント", "セカンダリー・ドミナント"},
	{"借用和音", "借用和音"},
	{"同主短調", "同主短調"},
	{"解決", "解決"},
	{"変則", "変則"},
	{"フレーズ", "フレーズ"},
	{"正格終止", "正格終止"},
	{"半終止", "半終止"},
	{"変格終止", "変格終止"},
	{"偽終止", "偽終止"},
	{"根音", "根音"},
	{"共通音", "共通音"},
	{"度", "度"},
	{"完全", "音程の種類"},
	{"長", "音程の種類"},
	{"短", "音程の種類"},
	{"増", "音程の種類"},
	{"減", "音程の種類"},
	{"落ち着く", "トニック"},
	{"動き出す", "サブドミナント"},
	{"トニックへ向かう緊張を作る", "ドミナント"},
	{"よく使われる", "`Preference`"},
	{"より少ない", "`Preference`"},
	{"ドリアン", "教会旋法"},
	{"フリジアン", "教会旋法"},
	{"リディアン", "教会旋法"},
	{"ミクソリディアン", "教会旋法"},
	{"ロクリアン", "教会旋法"},
	{"半音", "半音"},
	{"重ねると濁りやすい", "テンションの注意"},
	{"ダイアトニックでない音", "ダイアトニックでない音"},
	{"T", "機能"},
	{"S", "機能"},
	{"D", "機能"},
}

// plainSection is the section of the glossary that lists the words of the
// sentences that are not words of music theory: everyday words, and 和音,
// which every definition of the glossary is written with. The list lives in
// the glossary, not here, so that a word is added only by changing the
// glossary, which waits for the owner's OK (#411).
const plainSection = "## 文に使う平易な語"

// styleWords are the words of the styles, by the contract's identifier, as a
// sentence says them. A sentence of the mechanism says a style only from the
// preference label of its candidate, and an impression only from its own
// style (止め方 3 in docs/architecture/explanations.md).
var styleWords = map[string]string{"classical": "クラシック"}

// notationToken is a run of the characters chord names, Roman numerals, marks
// of a function and numbers are written with.
var notationToken = regexp.MustCompile(`[A-Za-z0-9♯♭𝄪𝄫()/+]+`)

// TestSentencesSayOnlyWordsOfTheGlossary checks the words of every sentence
// the next candidates carry (and those of the chords of chordSentences), in each of the twelve major keys, with no chord
// before and after each candidate placed after I and IV (so that the
// candidate ends a full phrase). Each theory word is in the glossary. A
// sentence says nothing but these words, the plain words, chord names, Roman
// numerals and numbers (as notation reads them), and the style of its
// candidate's preference label (for an impression, its own style): a word the
// glossary does not hold, a style not from a label, or the name of a source is
// left over and fails. The
// candidates for a slot to fill carry sentences made of the same labels, so
// they are not asked.
func TestSentencesSayOnlyWordsOfTheGlossary(t *testing.T) {
	rows := glossaryRows(t)
	plain := plainWordsOf(t)
	for _, w := range theoryWords {
		row, ok := rows[w.row]
		if !ok {
			t.Errorf("%q: the glossary has no row %q", w.word, w.row)
			continue
		}
		if !strings.Contains(row, w.word) {
			t.Errorf("%q: the row %q of the glossary does not say it: %s", w.word, w.row, row)
		}
	}

	used := map[string]bool{}
	for s, at := range candidateSentences(t) {
		for _, p := range leftOver(s.text, s.style, plain, used) {
			t.Errorf("%s: %q: %s", at, s.text, p)
		}
	}
	for _, w := range theoryWords {
		if !used[w.word] {
			t.Errorf("no sentence says the theory word %q; take it out of the list", w.word)
		}
	}
	for _, w := range plain {
		if !used[w] {
			t.Errorf("no sentence says the plain word %q; take it out of %q in the glossary", w, plainSection)
		}
	}
}

// leftOver returns what is wrong with the words of a sentence said within the
// style given (its candidate's preference label, or an impression's own; ""
// for none), and marks
// the words it says in used.
func leftOver(s, style string, plainWords []string, used map[string]bool) []string {
	var out []string
	if w, ok := styleWords[style]; ok && strings.Contains(s, w) {
		used[w] = true
		s = strings.ReplaceAll(s, w, " ")
	}
	marks := isMark()
	s = notationToken.ReplaceAllStringFunc(s, func(tok string) string {
		switch {
		case marks[tok]:
			used[tok] = true
		case isNotation(tok):
		default:
			out = append(out, fmt.Sprintf("%q is not a chord name, a Roman numeral, a number or a mark", tok))
		}
		return " "
	})
	words := slices.Clone(plainWords)
	for _, w := range theoryWords {
		if !marks[w.word] {
			words = append(words, w.word)
		}
	}
	// The longer words first, so that ドミナント is not taken out of
	// セカンダリー・ドミナント, nor 和音 out of 借用和音.
	slices.SortStableFunc(words, func(a, b string) int { return len([]rune(b)) - len([]rune(a)) })
	for _, w := range words {
		if strings.Contains(s, w) {
			used[w] = true
			s = strings.ReplaceAll(s, w, " ")
		}
	}
	left := strings.FieldsFunc(s, func(r rune) bool { return !unicode.In(r, unicode.Han, unicode.Katakana, unicode.Latin) })
	if len(left) > 0 {
		out = append(out, fmt.Sprintf("says %q, which is in no list and not from its labels", left))
	}
	return out
}

// isMark tells which theory words are written as notation is (T, S, D), so
// that they are told from the chord names as tokens, not taken out of them.
func isMark() map[string]bool {
	out := map[string]bool{}
	for _, w := range theoryWords {
		if notationToken.FindString(w.word) == w.word {
			out[w.word] = true
		}
	}
	return out
}

// isNotation tells whether a token is a chord name, a note name, a Roman
// numeral or a number, all of which the sentences write by notation.
func isNotation(tok string) bool {
	if strings.Trim(tok, "0123456789") == "" {
		return true
	}
	if _, err := notation.ParseChord(tok); err == nil {
		return true
	}
	if _, err := notation.ParseNoteName(tok); err == nil {
		return true
	}
	_, err := notation.ParseRoman(tok)
	return err == nil
}

// glossaryRows maps the term of each row of the tables of docs/glossary.md
// (its first cell, and that cell without what it adds in （）) to the row.
// plainWordsOf reads the words of the section of plain words of the glossary:
// the first cell of each row of its table.
func plainWordsOf(t *testing.T) []string {
	t.Helper()
	data, err := os.ReadFile(glossaryPath)
	if err != nil {
		t.Fatalf("reading the glossary: %v", err)
	}
	_, section, ok := strings.Cut(string(data), "\n"+plainSection+"\n")
	if !ok {
		t.Fatalf("the glossary has no section %q", plainSection)
	}
	if next := strings.Index(section, "\n## "); next >= 0 {
		section = section[:next]
	}
	var out []string
	for _, line := range strings.Split(section, "\n") {
		if !strings.HasPrefix(line, "| ") || strings.HasPrefix(line, "| 語 |") || strings.HasPrefix(line, "| ---") {
			continue
		}
		out = append(out, strings.TrimSpace(strings.Split(line, "|")[1]))
	}
	if len(out) == 0 {
		t.Fatalf("no words found in %q of the glossary", plainSection)
	}
	return out
}

func glossaryRows(t *testing.T) map[string]string {
	t.Helper()
	f, err := os.Open(glossaryPath)
	if err != nil {
		t.Fatalf("opening the glossary: %v", err)
	}
	defer func() { _ = f.Close() }()
	out := map[string]string{}
	scanner := bufio.NewScanner(f)
	for scanner.Scan() {
		line := scanner.Text()
		if !strings.HasPrefix(line, "| ") {
			continue
		}
		term := strings.TrimSpace(strings.Split(line, "|")[1])
		out[term] = line
		if i := strings.Index(term, "（"); i > 0 {
			out[term[:i]] = line
		}
	}
	if err := scanner.Err(); err != nil {
		t.Fatalf("reading the glossary: %v", err)
	}
	if len(out) == 0 {
		t.Fatalf("no rows found in %s", glossaryPath)
	}
	return out
}

// explainedCandidate is the part of a candidate the sentences are checked
// with.
type explainedCandidate struct {
	Chord struct {
		Name string `json:"name"`
	} `json:"chord"`
	Roman struct {
		Numeral string `json:"numeral"`
	} `json:"roman"`
	Preference *struct {
		Style string `json:"style"`
	} `json:"preference"`
	Explanation struct {
		Brief *struct {
			Text string `json:"text"`
		} `json:"brief"`
		Mechanism []struct {
			Text string `json:"text"`
		} `json:"mechanism"`
		Impression []styledImpression `json:"impression"`
	} `json:"explanation"`
}

// styledImpression is the part of an impression the sentences are checked
// with.
type styledImpression struct {
	Text  string `json:"text"`
	Style string `json:"style"`
}

// styledSentence is a sentence and the style of its candidate's preference
// label ("" for none).
type styledSentence struct{ style, text string }

// candidateSentences returns each sentence of the next candidates of the
// progressions TestSentencesSayOnlyWordsOfTheGlossary names, with where it was
// first found. The keys are asked in parallel.
func candidateSentences(t *testing.T) map[styledSentence]string {
	t.Helper()
	handler := httpapi.NewHandler(serverDeps(t))
	var mu sync.Mutex
	out := map[styledSentence]string{}
	t.Run("keys", func(t *testing.T) {
		for _, key := range []string{"C", "G", "D", "A", "E", "B", "F♯", "D♭", "A♭", "E♭", "B♭", "F"} {
			t.Run(key, func(t *testing.T) {
				t.Parallel()
				first := askNext(t, handler, key, nil)
				byNumeral := map[string]string{}
				for _, c := range first {
					byNumeral[c.Roman.Numeral] = c.Chord.Name
				}
				inputs := [][]string{nil}
				for _, c := range first {
					inputs = append(inputs, []string{byNumeral["I"], byNumeral["IV"], c.Chord.Name})
				}
				for s, at := range chordSentences(t, handler, key, first, byNumeral) {
					mu.Lock()
					if _, ok := out[s]; !ok {
						out[s] = at
					}
					mu.Unlock()
				}
				for _, chords := range inputs {
					for _, c := range askNext(t, handler, key, chords) {
						at := fmt.Sprintf("%s major, after %v, %s", key, chords, c.Chord.Name)
						mu.Lock()
						for _, s := range c.sentences() {
							if _, ok := out[s]; !ok {
								out[s] = at
							}
						}
						mu.Unlock()
					}
				}
			})
		}
	})
	return out
}

// sentences returns the brief, the mechanism and the impressions of the
// candidate, an impression with its own style.
func (c explainedCandidate) sentences() []styledSentence {
	style := ""
	if c.Preference != nil {
		style = c.Preference.Style
	}
	var out []styledSentence
	if b := c.Explanation.Brief; b != nil {
		out = append(out, styledSentence{style, b.Text})
	}
	for _, s := range c.Explanation.Mechanism {
		out = append(out, styledSentence{style, s.Text})
	}
	for _, i := range c.Explanation.Impression {
		out = append(out, styledSentence{i.Style, i.Text})
	}
	return out
}

// askNext returns the next candidates of the progression of the chords, a
// slot of four beats each, in the major key.
func askNext(t *testing.T, handler http.Handler, key string, chords []string) []explainedCandidate {
	t.Helper()
	slots := make([]map[string]any, 0, len(chords))
	for _, c := range chords {
		slots = append(slots, map[string]any{"chord": c, "beats": 4})
	}
	body, err := json.Marshal(map[string]any{"progression": map[string]any{"key": key, "slots": slots}, "beats": 4})
	if err != nil {
		t.Fatal(err)
	}
	rec := httptest.NewRecorder()
	req := httptest.NewRequestWithContext(t.Context(), http.MethodPost, nextCandidatesPath, strings.NewReader(string(body)))
	req.Header.Set("Content-Type", "application/json")
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("%s major, after %v: status = %d\n%s", key, chords, rec.Code, rec.Body)
	}
	var got struct {
		Groups []struct {
			Candidates []explainedCandidate `json:"candidates"`
		} `json:"groups"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	var out []explainedCandidate
	for _, g := range got.Groups {
		out = append(out, g.Candidates...)
	}
	return out
}

// chordSentences returns each sentence of the chords that are no candidates,
// with where it was found: the variations of each first candidate, and the
// slots of a progression of every first candidate, V7(11) and iiim7(♭9,♭13)
// (whose tensions are a half step above a chord tone, so that the cautions
// speak) and, in C, B♯ (read as facts only, so that its members speak).
func chordSentences(t *testing.T, handler http.Handler, key string, first []explainedCandidate, byNumeral map[string]string) map[styledSentence]string {
	t.Helper()
	out := map[styledSentence]string{}
	chords := make([]string, 0, len(first)+3)
	for _, c := range first {
		chords = append(chords, c.Chord.Name)
		at := fmt.Sprintf("%s major, the variations of %s", key, c.Chord.Name)
		for _, s := range askChords(t, handler, variationsPath, map[string]any{"key": key, "chord": c.Chord.Name}, "variations") {
			out[s] = at
		}
	}
	chords = append(chords, byNumeral["V7"]+"(11)", byNumeral["iii7"]+"(♭9,♭13)")
	if key == "C" {
		chords = append(chords, "B♯")
	}
	slots := make([]map[string]any, 0, len(chords))
	for _, c := range chords {
		slots = append(slots, map[string]any{"chord": c, "beats": 4})
	}
	at := fmt.Sprintf("%s major, the readings of %v", key, chords)
	for _, s := range askChords(t, handler, readingsPath, map[string]any{"key": key, "slots": slots}, "slots") {
		out[s] = at
	}
	return out
}

// askChords posts the body and returns the sentences of the mechanism (with
// no style) and the impressions (with their own) of each element of the list
// the answer holds under the name.
func askChords(t *testing.T, handler http.Handler, path string, body map[string]any, list string) []styledSentence {
	t.Helper()
	b, err := json.Marshal(body)
	if err != nil {
		t.Fatal(err)
	}
	rec := httptest.NewRecorder()
	req := httptest.NewRequestWithContext(t.Context(), http.MethodPost, path, strings.NewReader(string(b)))
	req.Header.Set("Content-Type", "application/json")
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("%s %s: status = %d\n%s", path, b, rec.Code, rec.Body)
	}
	var got map[string][]struct {
		Explanation struct {
			Mechanism []struct {
				Text string `json:"text"`
			} `json:"mechanism"`
			Impression []styledImpression `json:"impression"`
		} `json:"explanation"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	var out []styledSentence
	for _, e := range got[list] {
		for _, s := range e.Explanation.Mechanism {
			out = append(out, styledSentence{"", s.Text})
		}
		for _, i := range e.Explanation.Impression {
			out = append(out, styledSentence{i.Style, i.Text})
		}
	}
	return out
}
