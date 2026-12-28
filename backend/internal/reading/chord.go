package reading

import (
	"fmt"
	"slices"

	"github.com/hassaku63/chord-rambler/backend/internal/material"
	"github.com/hassaku63/chord-rambler/backend/internal/relation"
)

// Kind is what a reading calls a chord. The zero value, FactsOnly, gives no
// name.
type Kind int

// The kinds of a chord in a major key (docs/architecture/theory-conventions.md,
// 1 to 3).
const (
	// FactsOnly gives no name: only the facts (the position, if any, and the
	// members) are said. A chord spelled enharmonically, such as B♯ major in
	// C, is read so (#89).
	FactsOnly Kind = iota
	// Diatonic is a chord whose notes judged (relation.JudgedNotes) are all
	// notes of the scale of the key, by spelling. Tensions and other basses
	// are not looked at, so G7(♭9) and C/F♯ are diatonic in C; the fourth of
	// Fsus4 (B♭) is, so it is not. The one exception is vii°7 in major
	// (Bdim7 in C), whose lowered seventh is outside the scale
	// (isLeadingToneSeventh).
	Diatonic
	// Borrowed is a chord whose notes judged are all notes of a mode on the
	// same tonic other than the major scale, by spelling. Secondary dominants
	// are not borrowed.
	Borrowed
	// SecondaryDominant is a chord of the shape of a secondary dominant
	// (relation.SecondaryDominantShape). It keeps the name whatever follows.
	SecondaryDominant
)

// String returns the name of the constant, for tests and logs. The words
// shown to people belong to the text.
func (k Kind) String() string {
	switch k {
	case FactsOnly:
		return "FactsOnly"
	case Diatonic:
		return "Diatonic"
	case Borrowed:
		return "Borrowed"
	case SecondaryDominant:
		return "SecondaryDominant"
	default:
		return fmt.Sprintf("Kind(%d)", int(k))
	}
}

// Function is the harmonic function of a diatonic chord. The zero value,
// NoFunction, is what every other kind has.
type Function int

// The three functions (docs/architecture/theory-conventions.md, 1).
const (
	NoFunction Function = iota
	Tonic
	Subdominant
	Dominant
)

// String returns the name of the constant, for tests and logs.
func (f Function) String() string {
	switch f {
	case NoFunction:
		return "NoFunction"
	case Tonic:
		return "Tonic"
	case Subdominant:
		return "Subdominant"
	case Dominant:
		return "Dominant"
	default:
		return fmt.Sprintf("Function(%d)", int(f))
	}
}

// functions is the function of each degree of a major key, from 1: I, iii
// and vi are tonic, ii and IV subdominant, V and vii° dominant.
var functions = [...]Function{Tonic, Subdominant, Tonic, Subdominant, Dominant, Tonic, Dominant}

// Reading is one reading of a chord in a key.
type Reading struct {
	// Key is the key the chord was read in.
	Key material.Scale
	// Kind is what the chord is called.
	Kind Kind
	// Function is set for a diatonic chord only, from its degree.
	Function Function
	// Target is the degree a secondary dominant points to (2 to 6), and 0
	// for the other kinds.
	Target int
	// Modes are the parallel modes that hold the notes judged of a borrowed
	// chord by spelling, in the order of material.Mode, and nil for the other
	// kinds.
	Modes []material.Mode
}

// FromParallelMinor reports whether a borrowed chord is said to come from the
// parallel minor: its modes hold the natural minor (Aeolian). When it does
// not, the chord is said to come from the modes by name.
func (r Reading) FromParallelMinor() bool {
	return r.Kind == Borrowed && slices.Contains(r.Modes, material.Aeolian)
}

// ChordReading holds the readings of one chord: the main reading, and the
// others that may be listed beside it. For now there are no others (#101,
// B1).
type ChordReading struct {
	Main   Reading
	Others []Reading
}

// ReadChord reads the chord in the major key. The kind is decided in this
// order:
//
//  1. a secondary dominant, when the chord has the shape of one
//     (relation.SecondaryDominantShape);
//  2. diatonic, when the scale of the key holds the notes judged
//     (relation.JudgedNotes: the root, the second to the seventh members and
//     a bass a minor seventh above the root) by spelling, or when the chord
//     is the leading-tone seventh with its seventh lowered (vii°7, Bdim7 in
//     C), which is read as dominant (#397);
//  3. borrowed, when another mode on the tonic holds them by spelling;
//  4. facts only, otherwise. A chord spelled enharmonically (A♯ or B♯ major
//     in C) is read so, and so is a chord whose root has no position.
//
// A note is held by a mode when the interval from the tonic up to it is one
// of the mode, so a mode that cannot be spelled on the tonic within a double
// sharp or flat is compared as well.
//
// It fails for a key other than Ionian (relation.ErrNotMajor).
func ReadChord(c material.Chord, key material.Scale) (ChordReading, error) {
	main, err := readMain(c, key)
	if err != nil {
		return ChordReading{}, err
	}
	return ChordReading{Main: main}, nil
}

func readMain(c material.Chord, key material.Scale) (Reading, error) {
	r := Reading{Key: key}
	target, ok, err := relation.SecondaryDominantShape(c, key)
	if err != nil {
		return Reading{}, fmt.Errorf("read chord: %w", err)
	}
	if ok {
		r.Kind, r.Target = SecondaryDominant, target
		return r, nil
	}
	if isLeadingToneSeventh(c, key) {
		r.Kind, r.Function = Diatonic, functions[6]
		return r, nil
	}
	modes := relation.ModesHolding(relation.JudgedNotes(c), key.Tonic())
	if slices.Contains(modes, material.Ionian) {
		pos, err := relation.PositionOf(c, key)
		if err != nil {
			// Not reached: the key is Ionian (SecondaryDominantShape would
			// have failed) and the root is a note of its scale, so it has a
			// position without alteration.
			panic(err)
		}
		r.Kind, r.Function = Diatonic, functions[pos.Degree()-1]
		return r, nil
	}
	if len(modes) > 0 {
		r.Kind, r.Modes = Borrowed, modes
	}
	return r, nil
}

// isLeadingToneSeventh reports whether the chord is the fully diminished
// seventh on the leading tone of the major key (vii°7: Bdim7 in C), whose
// other notes judged are all of the scale. Composers in major nearly always
// lower the seventh of the leading-tone seventh chord, and vii°7 substitutes
// for an inversion of V7 (Open Music Theory v2, "Prolongation at Phrase
// Beginnings using the Leading-Tone Chord"; the owner's call on #397 and
// #399). The lowered seventh stays a note outside the key, as a fact. The key
// is Ionian: readMain is reached only then.
func isLeadingToneSeventh(c material.Chord, key material.Scale) bool {
	if c.Root() != key.Notes()[6] || c.Triad() != material.TriadDiminished ||
		c.Seventh() != material.SeventhDiminished {
		return false
	}
	seventh, ok := memberNumbered(c, 7)
	if !ok {
		return false // not reached: the seventh is diminished
	}
	others := slices.DeleteFunc(relation.JudgedNotes(c), func(n material.NoteName) bool { return n == seventh })
	return slices.Contains(relation.ModesHolding(others, key.Tonic()), material.Ionian)
}

// memberNumbered returns the member of the chord of the interval number.
func memberNumbered(c material.Chord, number int) (material.NoteName, bool) {
	notes := c.Notes()
	for i, iv := range c.Intervals() {
		if iv.Number() == number {
			return notes[i], true
		}
	}
	return material.NoteName{}, false
}
