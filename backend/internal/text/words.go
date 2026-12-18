package text

import (
	"github.com/hassaku63/chord-rambler/backend/internal/catalog"
	"github.com/hassaku63/chord-rambler/backend/internal/material"
	"github.com/hassaku63/chord-rambler/backend/internal/reading"
)

// The words of music theory the sentences use, each from docs/glossary.md.
// Every switch lists the constants of its type and has no default, so the
// lint (exhaustive) fails when a constant is added. A value that is none of
// the constants has no word: ok is false, and no sentence is made of it.

// functionWord returns the name of a function (トニック).
func functionWord(f reading.Function) (word string, ok bool) {
	switch f {
	case reading.Tonic:
		return "トニック", true
	case reading.Subdominant:
		return "サブドミナント", true
	case reading.Dominant:
		return "ドミナント", true
	case reading.NoFunction:
		return "", false
	}
	return "", false
}

// functionMark returns the short mark of a function (T), as the glossary
// writes it beside the name.
func functionMark(f reading.Function) (mark string, ok bool) {
	switch f {
	case reading.Tonic:
		return "T", true
	case reading.Subdominant:
		return "S", true
	case reading.Dominant:
		return "D", true
	case reading.NoFunction:
		return "", false
	}
	return "", false
}

// functionWork returns what a function does, in the words of its definition
// in the glossary (許す単純化 6 in docs/architecture/explanations.md).
func functionWork(f reading.Function) (work string, ok bool) {
	switch f {
	case reading.Tonic:
		return "落ち着く", true
	case reading.Subdominant:
		return "動き出す", true
	case reading.Dominant:
		return "トニックへ向かう緊張を作る", true
	case reading.NoFunction:
		return "", false
	}
	return "", false
}

// modeWord returns the name of a mode a borrowed chord is borrowed from
// (ドリアン). Ionian is the major key itself, not a mode a chord is borrowed
// from, so it has none. Aeolian is said as the parallel minor by the sentence,
// not by this name.
func modeWord(m material.Mode) (word string, ok bool) {
	switch m {
	case material.Dorian:
		return "ドリアン", true
	case material.Phrygian:
		return "フリジアン", true
	case material.Lydian:
		return "リディアン", true
	case material.Mixolydian:
		return "ミクソリディアン", true
	case material.Aeolian:
		return "自然短音階", true
	case material.Locrian:
		return "ロクリアン", true
	case material.Ionian:
		return "", false
	}
	return "", false
}

// cadenceWord returns the name of a cadence (正格終止). NoCadence names none.
func cadenceWord(c reading.Cadence) (word string, ok bool) {
	switch c {
	case reading.AuthenticCadence:
		return "正格終止", true
	case reading.HalfCadence:
		return "半終止", true
	case reading.PlagalCadence:
		return "変格終止", true
	case reading.DeceptiveCadence:
		return "偽終止", true
	case reading.NoCadence:
		return "", false
	}
	return "", false
}

// qualityWord returns the name of the quality of an interval (完全).
func qualityWord(q material.Quality) (word string, ok bool) {
	switch q {
	case material.Perfect:
		return "完全", true
	case material.Major:
		return "長", true
	case material.Minor:
		return "短", true
	case material.Augmented:
		return "増", true
	case material.Diminished:
		return "減", true
	}
	return "", false
}

// preferenceWord returns how often a move is made, as the glossary names the
// grades of a preference (よく使われる). Unstated is not a statement of
// frequency, so it has none.
func preferenceWord(p catalog.Preference) (word string, ok bool) {
	switch p {
	case catalog.Common:
		return "よく使われる", true
	case catalog.LessCommon:
		return "より少ない", true
	case catalog.Unstated:
		return "", false
	}
	return "", false
}

// styleWord returns the name of the style a preference is limited to
// (クラシック). The sentences take the style from the label through here only.
// The zero value (a style never set) has none.
func styleWord(s catalog.Style) (word string, ok bool) {
	switch s {
	case catalog.Classical:
		return "クラシック", true
	case 0:
		return "", false
	}
	return "", false
}
