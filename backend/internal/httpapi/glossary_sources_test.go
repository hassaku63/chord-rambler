package httpapi_test

import (
	"os"
	"regexp"
	"strings"
	"testing"
)

// sourcedSections are the sections of the glossary whose every row says where
// its word comes from, in a last column 出どころ (#411, #419).
var sourcedSections = []string{"## 音楽の語", "## このプロダクトの語", "## 画面の語"}

// sourceValue is the value of the column: a dictionary or textbook with what
// it is, an issue where the owner chose the word, or 未確認 until the owner
// has looked.
var sourceValue = regexp.MustCompile(`^(辞典・教材（[^）]+.*）|所有者の判断（#\d+(、#\d+)*）|未確認)$`)

func TestGlossaryRowsSayWhereTheirWordsComeFrom(t *testing.T) {
	data, err := os.ReadFile(glossaryPath)
	if err != nil {
		t.Fatalf("reading the glossary: %v", err)
	}
	for _, name := range sourcedSections {
		_, section, ok := strings.Cut(string(data), "\n"+name+"\n")
		if !ok {
			t.Errorf("the glossary has no section %q", name)
			continue
		}
		if next := strings.Index(section, "\n## "); next >= 0 {
			section = section[:next]
		}
		lines := strings.Split(section, "\n")
		rows := 0
		for i, line := range lines {
			if !strings.HasPrefix(line, "| ") || strings.HasPrefix(line, "| ---") {
				continue
			}
			cells := strings.Split(strings.TrimSuffix(line, "|"), "|")
			last := strings.TrimSpace(cells[len(cells)-1])
			if i+1 < len(lines) && strings.HasPrefix(lines[i+1], "| ---") {
				if last != "出どころ" {
					t.Errorf("%s: the table's last column is %q, not 出どころ", name, last)
				}
				continue
			}
			rows++
			if !sourceValue.MatchString(last) {
				t.Errorf("%s: %q says no source: want 辞典・教材（…）, 所有者の判断（#N） or 未確認, got %q", name, strings.TrimSpace(cells[1]), last)
			}
		}
		if rows == 0 {
			t.Errorf("%s: no rows found", name)
		}
	}
}
