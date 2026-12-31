package httpapi_test

import (
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"

	"github.com/hassaku63/chord-rambler/backend/internal/catalog"
	"github.com/hassaku63/chord-rambler/backend/internal/httpapi"
)

const (
	nextCandidatesPath = "/api/v1/progressions/next-candidates"
	slotCandidatesPath = "/api/v1/progressions/slot-candidates"
)

// serverDeps are the dependencies with the catalogues the server loads when
// it starts.
func serverDeps(t testing.TB) httpapi.Deps {
	t.Helper()
	transitions, err := catalog.LoadFunctionTransitions()
	if err != nil {
		t.Fatalf("loading the catalogue: %v", err)
	}
	associations, err := catalog.LoadAssociations()
	if err != nil {
		t.Fatalf("loading the catalogue: %v", err)
	}
	stocks, err := catalog.LoadStocks()
	if err != nil {
		t.Fatalf("loading the catalogue: %v", err)
	}
	return httpapi.Deps{
		Logger: slog.New(slog.DiscardHandler), Transitions: transitions, Associations: associations, Stocks: stocks,
	}
}

// post sends the body to the path of a handler given the catalogues the
// server loads when it starts, and returns what was written.
func post(t *testing.T, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	handler := httpapi.NewHandler(serverDeps(t))
	rec := httptest.NewRecorder()
	req := httptest.NewRequestWithContext(t.Context(), http.MethodPost, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	handler.ServeHTTP(rec, req)
	return rec
}

// candidateGroups is the answer of both candidate routes, each candidate kept
// as JSON.
type candidateGroups struct {
	Groups []struct {
		Kind       string            `json:"kind"`
		Candidates []json.RawMessage `json:"candidates"`
	} `json:"groups"`
}

type group struct {
	kind  string
	names []string // the chord names, in order; nil when not compared
	first string   // the first candidate, as JSON
}

// checkGroups checks the status, the order of the groups, their sizes or
// names, and the first candidate of each.
func checkGroups(t *testing.T, rec *httptest.ResponseRecorder, want []group) {
	t.Helper()
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200\n%s", rec.Code, rec.Body)
	}
	got := decode[candidateGroups](t, rec)
	if len(got.Groups) != len(want) {
		t.Fatalf("%d groups, want %d", len(got.Groups), len(want))
	}
	for i, w := range want {
		g := got.Groups[i]
		if g.Kind != w.kind {
			t.Errorf("group %d is %q, want %q", i, g.Kind, w.kind)
			continue
		}
		if w.names != nil {
			var names []string
			for _, c := range g.Candidates {
				var n struct {
					Chord struct {
						Name string `json:"name"`
					} `json:"chord"`
				}
				if err := json.Unmarshal(c, &n); err != nil {
					t.Fatal(err)
				}
				names = append(names, n.Chord.Name)
			}
			if !slices.Equal(names, w.names) {
				t.Errorf("%s: %q, want %q", w.kind, names, w.names)
			}
		}
		if len(g.Candidates) == 0 || !sameJSON(t, string(g.Candidates[0]), w.first) {
			t.Errorf("%s: first candidate\n got: %s\nwant: %s", w.kind, g.Candidates[0], w.first)
		}
	}
}

// After G7 in C, the diatonic chords to which the dominant commonly moves (the
// tonics: I, iii, vi) come first, each by its degree, triad before seventh
// (#116). G up to C is a fourth
// and they share G; G7 to C resolves as expected. The other groups go by the
// degree: V/ii (A) and ♭III (E♭, which phrygian, dorian and aeolian on C
// hold), each a step or a sixth from G, and G7 resolves irregularly to them.
// Each candidate carries the brief and the mechanism text makes of these
// labels, each sentence with the basis of its label.
func TestNextCandidatesAfterG7InC(t *testing.T) {
	rec := post(t, nextCandidatesPath, `{"progression": {"key": "C", "slots": [{"chord": "G7", "beats": 4}]}, "beats": 4}`)
	checkGroups(t, rec, []group{
		{"diatonic",
			[]string{"C", "Cmaj7", "Em", "Em7", "Am", "Am7", "Dm", "Dm7", "F", "Fmaj7", "G", "G7", "Bdim", "Bm7(♭5)"},
			`{"chord": {"basis": "definition", "name": "C"}, "roman": {"basis": "computation", "numeral": "I"}, "members": {"basis": "definition", "notes": ["C", "E", "G"]},
			  "reading": {"basis": "school", "kind": "diatonic", "function": "tonic", "modes": [], "fromParallelMinor": false},
			  "rootMotion": {"basis": "computation", "interval": "P4"}, "commonTones": {"basis": "computation", "count": 1},
			  "resolution": {"basis": "school", "resolution": "expected"},
			  "preference": {"basis": "convention", "from": "dominant", "to": "tonic", "preference": "common", "style": "classical"},
			  "branch": {"basis": "school", "index": 1, "seat": "tonic"},
			  "explanation": {"brief": {"basis": "school", "text": "前の和音が解決する先"}, "mechanism": [
			    {"basis": "school", "text": "ダイアトニックの和音で、トニックとして働き、落ち着く。"},
			    {"basis": "school", "text": "前の和音が期待した先へ進み、この動きを解決と呼ぶ。"},
			    {"basis": "computation", "text": "前の和音から、根音が完全 4 度上へ動く。"},
			    {"basis": "computation", "text": "前の和音との共通音が 1 つある。"},
			    {"basis": "convention", "text": "クラシックでは、D から T への動きはよく使われる。"}], "impression": []}}`},
		{"secondary-dominant",
			[]string{"A", "A7", "B", "B7", "C7", "D", "D7", "E", "E7"},
			`{"chord": {"basis": "definition", "name": "A"}, "roman": {"basis": "school", "numeral": "V/ii"}, "members": {"basis": "definition", "notes": ["A", "C♯", "E"]},
			  "reading": {"basis": "school", "kind": "secondary-dominant", "function": "none", "modes": [], "fromParallelMinor": false, "target": 2},
			  "rootMotion": {"basis": "computation", "interval": "M2"}, "commonTones": {"basis": "computation", "count": 0},
			  "resolution": {"basis": "school", "resolution": "irregular"},
			  "branch": {"basis": "school", "index": 4, "seat": "secondary-dominant"},
			  "explanation": {"brief": {"basis": "school", "text": "Dm へ向かうドミナント"}, "mechanism": [
			    {"basis": "school", "text": "Dm（ii）へ向かうドミナントで、セカンダリー・ドミナントと呼ぶ。"},
			    {"basis": "school", "text": "前の和音が期待した先と違う和音へ進み、この動きを変則と呼ぶ。"},
			    {"basis": "computation", "text": "前の和音から、根音が長 2 度上へ動く。"},
			    {"basis": "computation", "text": "前の和音との共通音はない。"}], "impression": []}}`},
		{"borrowed",
			[]string{"E♭", "E♭maj7", "Fm", "Fm7", "A♭", "A♭maj7", "B♭", "B♭7"},
			`{"chord": {"basis": "definition", "name": "E♭"}, "roman": {"basis": "computation", "numeral": "♭III"}, "members": {"basis": "definition", "notes": ["E♭", "G", "B♭"]},
			  "reading": {"basis": "school", "kind": "borrowed", "function": "none", "modes": ["dorian", "phrygian", "aeolian"], "fromParallelMinor": true},
			  "rootMotion": {"basis": "computation", "interval": "m6"}, "commonTones": {"basis": "computation", "count": 1},
			  "resolution": {"basis": "school", "resolution": "irregular"},
			  "branch": {"basis": "school", "index": 5, "seat": "borrowed"},
			  "explanation": {"brief": {"basis": "school", "text": "同主短調から借りた和音"}, "mechanism": [
			    {"basis": "school", "text": "同主短調から借りた和音で、借用和音と呼ぶ。"},
			    {"basis": "school", "text": "前の和音が期待した先と違う和音へ進み、この動きを変則と呼ぶ。"},
			    {"basis": "computation", "text": "前の和音から、根音が短 6 度上へ動く。"},
			    {"basis": "computation", "text": "前の和音との共通音が 1 つある。"}], "impression": []}}`},
	})
}

type branchMarkWant struct {
	index int
	seat  string
	chord string
}

// The examples of #203, written as branch marks on the next-candidates answer
// (index, seat, chord). Candidates that are not branches leave the mark out.
func TestNextCandidatesBranchMarks(t *testing.T) {
	tests := []struct {
		name, body string
		want       []branchMarkWant
	}{
		{"after C", `{"progression": {"key": "C", "slots": [{"chord": "C", "beats": 4}]}, "beats": 4}`,
			[]branchMarkWant{
				{1, "subdominant", "Dm"}, {2, "tonic", "Em"}, {3, "dominant", "G"},
				{4, "secondary-dominant", "A"}, {5, "borrowed", "E♭"},
			}},
		{"after G7", `{"progression": {"key": "C", "slots": [{"chord": "G7", "beats": 4}]}, "beats": 4}`,
			[]branchMarkWant{
				{1, "tonic", "C"}, {2, "subdominant", "Dm"}, {3, "dominant", "Bdim"},
				{4, "secondary-dominant", "A"}, {5, "borrowed", "E♭"},
			}},
		// C♭dim has no list of variations (its dim7 cannot be spelt), so
		// nothing is excluded; the candidates are still answered.
		{"after C♭dim", `{"progression": {"key": "C", "slots": [{"chord": "C♭dim", "beats": 4}]}, "beats": 4}`,
			[]branchMarkWant{
				{1, "tonic", "C"}, {2, "subdominant", "Dm"}, {3, "dominant", "G"},
				{4, "secondary-dominant", "A"}, {5, "borrowed", "E♭"},
			}},
		{"empty", `{"progression": {"key": "C", "slots": []}, "beats": 4}`,
			[]branchMarkWant{
				{1, "tonic", "C"}, {2, "subdominant", "Dm"}, {3, "dominant", "G"},
				{4, "secondary-dominant", "A"}, {5, "borrowed", "E♭"},
			}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec := post(t, nextCandidatesPath, tt.body)
			if rec.Code != http.StatusOK {
				t.Fatalf("status = %d, want 200\n%s", rec.Code, rec.Body)
			}
			got := decode[candidateGroups](t, rec)
			type markedCandidate struct {
				Branch *struct {
					Basis string `json:"basis"`
					Index int    `json:"index"`
					Seat  string `json:"seat"`
				} `json:"branch"`
				Chord struct {
					Name string `json:"name"`
				} `json:"chord"`
			}
			var marked []branchMarkWant
			var total int
			for _, g := range got.Groups {
				for _, raw := range g.Candidates {
					total++
					var c markedCandidate
					if err := json.Unmarshal(raw, &c); err != nil {
						t.Fatal(err)
					}
					if c.Branch == nil {
						continue
					}
					if c.Branch.Basis != "school" {
						t.Errorf("%s: basis = %q, want school", c.Chord.Name, c.Branch.Basis)
					}
					marked = append(marked, branchMarkWant{c.Branch.Index, c.Branch.Seat, c.Chord.Name})
				}
			}
			if total != 31 {
				t.Errorf("%d candidates, want 31", total)
			}
			slices.SortFunc(marked, func(a, b branchMarkWant) int { return a.index - b.index })
			if !slices.Equal(marked, tt.want) {
				t.Errorf("marked = %v, want %v", marked, tt.want)
			}
		})
	}
}

// The examples of #224, written as branch marks on the slot-candidates answer.
func TestSlotCandidatesBranchMarks(t *testing.T) {
	tests := []struct {
		name, body string
		want       []branchMarkWant
	}{
		{"prepare in C [prepare] G7 C",
			`{"progression": {"key": "C", "slots": [
				{"chord": "C", "beats": 4},
				{"content": "unchosen", "beats": 4, "role": "prepare"},
				{"chord": "G7", "beats": 4},
				{"chord": "C", "beats": 4}]}, "slot": 1}`,
			[]branchMarkWant{
				{1, "subdominant", "Dm"}, {2, "subdominant", "F"}, {3, "tonic", "Em"},
			}},
		{"close in C F G7 [close]",
			`{"progression": {"key": "C", "slots": [
				{"chord": "C", "beats": 4}, {"chord": "F", "beats": 4}, {"chord": "G7", "beats": 4},
				{"content": "unchosen", "beats": 4, "role": "close"}]}, "slot": 3}`,
			[]branchMarkWant{
				{1, "tonic", "C"}, {2, "subdominant", "Dm"}, {3, "dominant", "Bdim"},
				{4, "secondary-dominant", "A"}, {5, "borrowed", "E♭"},
			}},
		{"no role in the last slot after C F G7",
			`{"progression": {"key": "C", "slots": [
				{"chord": "C", "beats": 4}, {"chord": "F", "beats": 4}, {"chord": "G7", "beats": 4},
				{"content": "unchosen", "beats": 4}]}, "slot": 3}`,
			[]branchMarkWant{
				{1, "tonic", "C"}, {2, "subdominant", "Dm"}, {3, "dominant", "Bdim"},
				{4, "secondary-dominant", "A"}, {5, "borrowed", "E♭"},
			}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec := post(t, slotCandidatesPath, tt.body)
			if rec.Code != http.StatusOK {
				t.Fatalf("status = %d, want 200\n%s", rec.Code, rec.Body)
			}
			got := decode[candidateGroups](t, rec)
			type markedCandidate struct {
				Branch *struct {
					Basis string `json:"basis"`
					Index int    `json:"index"`
					Seat  string `json:"seat"`
				} `json:"branch"`
				Chord struct {
					Name string `json:"name"`
				} `json:"chord"`
			}
			var marked []branchMarkWant
			var total int
			for _, g := range got.Groups {
				for _, raw := range g.Candidates {
					total++
					var c markedCandidate
					if err := json.Unmarshal(raw, &c); err != nil {
						t.Fatal(err)
					}
					if c.Branch == nil {
						continue
					}
					if c.Branch.Basis != "school" {
						t.Errorf("%s: basis = %q, want school", c.Chord.Name, c.Branch.Basis)
					}
					marked = append(marked, branchMarkWant{c.Branch.Index, c.Branch.Seat, c.Chord.Name})
				}
			}
			if total != 31 {
				t.Errorf("%d candidates, want 31", total)
			}
			slices.SortFunc(marked, func(a, b branchMarkWant) int { return a.index - b.index })
			if !slices.Equal(marked, tt.want) {
				t.Errorf("marked = %v, want %v", marked, tt.want)
			}
		})
	}
}

// A slot to prepare G7 in C is fitted by the subdominants, ii first; with no
// slot before it, the rest keep the order of the degrees. V/ii has no
// function, so it does not fit, and it goes on to G7 irregularly (it points
// to ii). ♭III neither, and it names no resolution. The explanation is made of
// the labels of the candidate only, not of those that look at the next slot or
// at the role.
func TestSlotCandidatesToPrepareG7InC(t *testing.T) {
	rec := post(t, slotCandidatesPath, `{"progression": {"key": "C", "slots": [
		{"content": "unchosen", "beats": 4, "role": "prepare"}, {"chord": "G7", "beats": 4}]}, "slot": 0}`)
	checkGroups(t, rec, []group{
		{"diatonic",
			[]string{"Dm", "Dm7", "F", "Fmaj7", "C", "Cmaj7", "Em", "Em7", "G", "G7", "Am", "Am7", "Bdim", "Bm7(♭5)"},
			`{"chord": {"basis": "definition", "name": "Dm"}, "roman": {"basis": "computation", "numeral": "ii"}, "members": {"basis": "definition", "notes": ["D", "F", "A"]},
			  "reading": {"basis": "school", "kind": "diatonic", "function": "subdominant", "modes": [], "fromParallelMinor": false},
			  "branch": {"basis": "school", "index": 1, "seat": "subdominant"},
			  "explanation": {"brief": {"basis": "school", "text": "動き出す（サブドミナント）"}, "mechanism": [
			    {"basis": "school", "text": "ダイアトニックの和音で、サブドミナントとして働き、動き出す。"}], "impression": []},
			  "nextResolution": {"basis": "school", "resolution": "none"},
			  "roleFit": {"basis": "school", "fit": "fits", "unmet": []}}`},
		{"secondary-dominant", nil,
			`{"chord": {"basis": "definition", "name": "A"}, "roman": {"basis": "school", "numeral": "V/ii"}, "members": {"basis": "definition", "notes": ["A", "C♯", "E"]},
			  "reading": {"basis": "school", "kind": "secondary-dominant", "function": "none", "modes": [], "fromParallelMinor": false, "target": 2},
			  "explanation": {"brief": {"basis": "school", "text": "Dm へ向かうドミナント"}, "mechanism": [
			    {"basis": "school", "text": "Dm（ii）へ向かうドミナントで、セカンダリー・ドミナントと呼ぶ。"}], "impression": []},
			  "nextResolution": {"basis": "school", "resolution": "irregular"},
			  "roleFit": {"basis": "school", "fit": "misfits", "unmet": ["function"]}}`},
		{"borrowed", nil,
			`{"chord": {"basis": "definition", "name": "E♭"}, "roman": {"basis": "computation", "numeral": "♭III"}, "members": {"basis": "definition", "notes": ["E♭", "G", "B♭"]},
			  "reading": {"basis": "school", "kind": "borrowed", "function": "none", "modes": ["dorian", "phrygian", "aeolian"], "fromParallelMinor": true},
			  "explanation": {"brief": {"basis": "school", "text": "同主短調から借りた和音"}, "mechanism": [
			    {"basis": "school", "text": "同主短調から借りた和音で、借用和音と呼ぶ。"}], "impression": []},
			  "nextResolution": {"basis": "school", "resolution": "none"},
			  "roleFit": {"basis": "school", "fit": "misfits", "unmet": ["function"]}}`},
	})
}

// TestCandidatesRejectWhatTheEngineRefuses checks every 400 of the candidate
// and variation routes, one case each.
func TestCandidatesRejectWhatTheEngineRefuses(t *testing.T) {
	tests := []struct {
		name, path, body string
		wantDetail       []string
	}{
		{"no beats", nextCandidatesPath,
			`{"progression": {"key": "C", "slots": []}, "beats": 0}`, []string{"slot 0", "one beat"}},
		{"crosses a phrase", nextCandidatesPath,
			`{"progression": {"key": "C", "slots": [{"chord": "C", "beats": 12}]}, "beats": 8}`, []string{"slot 1", "boundary of a phrase"}},
		{"key that cannot be spelt", nextCandidatesPath,
			`{"progression": {"key": "E♯", "slots": []}, "beats": 4}`, []string{"slot 0", "double sharp"}},
		{"progression not read", nextCandidatesPath,
			`{"progression": {"key": "C", "slots": [{"chord": "Dmx7", "beats": 4}]}, "beats": 4}`, []string{"slot 0", `"Dmx7"`}},
		{"place of a wrong type", nextCandidatesPath,
			`{"progression": {"key": "C", "slots": [{"chord": "C", "beats": "4"}]}, "beats": 4}`,
			[]string{"progression.slots[0].beats: expected integer"}},
		{"slot outside", slotCandidatesPath,
			`{"progression": {"key": "C", "slots": [{"chord": "C", "beats": 4}]}, "slot": 1}`, []string{"slot 1", "outside"}},
		{"slot left out", slotCandidatesPath,
			`{"progression": {"key": "C", "slots": [{"chord": "C", "beats": 4}]}}`, []string{"slot: required"}},
		{"no third", variationsPath, `{"key": "C", "chord": "Csus4"}`, []string{"major, minor or diminished"}},
		{"chord not read", variationsPath, `{"key": "C", "chord": "Cmx"}`, []string{"chord", `"Cmx"`}},
		{"key not read", variationsPath, `{"key": "H", "chord": "C"}`, []string{"key"}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec := post(t, tt.path, tt.body)
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status = %d, want 400\n%s", rec.Code, rec.Body)
			}
			if ct := rec.Header().Get("Content-Type"); ct != "application/problem+json" {
				t.Errorf("Content-Type = %q, want application/problem+json", ct)
			}
			body := decode[struct {
				Detail string `json:"detail"`
			}](t, rec)
			for _, want := range tt.wantDetail {
				if !strings.Contains(body.Detail, want) {
					t.Errorf("detail = %q, want it to contain %q", body.Detail, want)
				}
			}
		})
	}
}

// TestRefusalsAreWrittenForTheUser checks that each sentinel error of the
// engine that is a 400 is answered with the sentence of the table, with the
// slot where the handler knows it, and with no Go name or internal prefix.
func TestRefusalsAreWrittenForTheUser(t *testing.T) {
	const phraseless = `{"key": "C", "slots": [{"chord": "C", "beats": 12}]}`
	tests := []struct {
		name, path, body string
		text             string // the sentence of the table
		slot             string // the prefix the handler knows, or ""
	}{
		{"index", slotCandidatesPath,
			`{"progression": {"key": "C", "slots": [{"chord": "C", "beats": 4}]}, "slot": 1}`,
			"the slot is outside the progression", "slot 1: "},
		{"length of the next slot", nextCandidatesPath,
			`{"progression": {"key": "C", "slots": [{"chord": "C", "beats": 4}]}, "beats": 0}`,
			"a slot must be at least one beat long", "slot 1: "},
		{"length in the progression", nextCandidatesPath,
			`{"progression": {"key": "C", "slots": [{"chord": "C", "beats": 0}]}, "beats": 4}`,
			"a slot must be at least one beat long", "slot 0: "},
		{"phrase of the next slot", nextCandidatesPath,
			`{"progression": ` + phraseless + `, "beats": 8}`,
			"a slot must not cross the boundary of a phrase", "slot 1: "},
		{"phrase in the progression", nextCandidatesPath,
			`{"progression": {"key": "C", "slots": [{"chord": "C", "beats": 12}, {"chord": "G", "beats": 8}]}, "beats": 4}`,
			"a slot must not cross the boundary of a phrase", "slot 1: "},
		{"alteration of a candidate", nextCandidatesPath,
			`{"progression": {"key": "E♯", "slots": []}, "beats": 4}`,
			"a note would need more than a double sharp or a double flat", "slot 0: "},
		{"alteration of a key", nextCandidatesPath,
			`{"progression": {"key": "B𝄪", "slots": []}, "beats": 4}`,
			"a note would need more than a double sharp or a double flat", `key "B𝄪": `},
		{"alteration in a variation", variationsPath,
			`{"key": "C", "chord": "C♭dim"}`, "a note would need more than a double sharp or a double flat", ""},
		{"no triad quality", variationsPath,
			`{"key": "C", "chord": "Csus4"}`, "variations are made only for a chord whose triad is major, minor or diminished", ""},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec := post(t, tt.path, tt.body)
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status = %d, want 400\n%s", rec.Code, rec.Body)
			}
			body := decode[struct {
				Detail string `json:"detail"`
			}](t, rec)
			if want := tt.slot + tt.text; body.Detail != want {
				t.Errorf("detail = %q, want %q", body.Detail, want)
			}
			for _, bad := range []string{"Triad", "Err", "candidate:", "slot candidates for", "variations of the chord"} {
				if strings.Contains(body.Detail, bad) {
					t.Errorf("detail = %q, has the internal %q", body.Detail, bad)
				}
			}
		})
	}
}

// slotOfProblem reads the slot field of a problem response: -1 when the
// document has none.
func slotOfProblem(t *testing.T, rec *httptest.ResponseRecorder) int {
	t.Helper()
	var doc map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &doc); err != nil {
		t.Fatalf("the response is not JSON: %v", err)
	}
	v, ok := doc["slot"]
	if !ok {
		return -1
	}
	f, isNumber := v.(float64)
	if !isNumber {
		t.Fatalf("slot = %v, want a number", v)
	}
	return int(f)
}

// TestProblemsCarryTheSlotTheyAreIn checks the slot field of each failure that
// is in one slot, and that a failure that is not in one has none.
func TestProblemsCarryTheSlotTheyAreIn(t *testing.T) {
	tests := []struct {
		name, path, body string
		want             int // -1 for no slot field
	}{
		{"unreadable chord name", readingsPath,
			`{"key": "C", "slots": [{"chord": "C", "beats": 4}, {"chord": "Dmx7", "beats": 4}]}`, 1},
		{"unknown role", readingsPath,
			`{"key": "C", "slots": [{"chord": "C", "beats": 4, "role": "tonic"}]}`, 0},
		{"no beats", readingsPath, `{"key": "C", "slots": [{"chord": "C", "beats": 0}]}`, 0},
		{"crosses a phrase", readingsPath,
			`{"key": "C", "slots": [{"chord": "C", "beats": 12}, {"chord": "G", "beats": 8}]}`, 1},
		{"notes: unreadable chord name", notesPath,
			`{"key": "C", "slots": [{"chord": "C", "beats": 4}, {"chord": "Dmx7", "beats": 4}]}`, 1},
		{"next: the slot to add", nextCandidatesPath,
			`{"progression": {"key": "C", "slots": [{"chord": "C", "beats": 12}]}, "beats": 8}`, 1},
		{"next: no beats", nextCandidatesPath,
			`{"progression": {"key": "C", "slots": []}, "beats": 0}`, 0},
		{"next: progression not read", nextCandidatesPath,
			`{"progression": {"key": "C", "slots": [{"chord": "Dmx7", "beats": 4}]}, "beats": 4}`, 0},
		{"slot candidates: the slot asked", slotCandidatesPath,
			`{"progression": {"key": "C", "slots": [{"chord": "C", "beats": 4}]}, "slot": 1}`, 1},
		{"unreadable key", readingsPath, `{"key": "H", "slots": []}`, -1},
		{"not JSON", readingsPath, `{"key": "C", "slots": [`, -1},
		{"type of a field", readingsPath, `{"key": "C", "slots": [{"chord": "C", "beats": 2.5}]}`, -1},
		{"slot left out", slotCandidatesPath,
			`{"progression": {"key": "C", "slots": [{"chord": "C", "beats": 4}]}}`, -1},
		{"variations", variationsPath, `{"key": "C", "chord": "Csus4"}`, -1},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec := post(t, tt.path, tt.body)
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status = %d, want 400\n%s", rec.Code, rec.Body)
			}
			if got := slotOfProblem(t, rec); got != tt.want {
				t.Errorf("slot = %d, want %d\n%s", got, tt.want, rec.Body)
			}
		})
	}
}
