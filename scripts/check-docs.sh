#!/usr/bin/env bash
# Deterministic documentation checks. Part of `make check` and CI.
#
# What it enforces:
#   1. Every relative Markdown link resolves to an existing file.
#   2. Every repository path mentioned in backticks exists.
#   3. Agent instruction files stay within their line budget.
#   4. No merge conflict markers are left in any Markdown file.
#   5. No Markdown file uses a word the glossary lists as replaced (使わない語).
#
# No dependencies beyond bash, git, grep, sed, find. Must stay portable (macOS/Linux).
set -uo pipefail

cd "$(dirname "$0")/.." || exit 1

problems=$(mktemp)
trap 'rm -f "$problems"' EXIT
problem() { printf 'docs-check: %s\n' "$*" | tee -a "$problems" >&2; }

# Markdown files we own (skip dependencies).
md_files() {
  find . -type f -name '*.md' \
    -not -path '*/node_modules/*' \
    -not -path './.git/*' | sort
}

# --- 1. relative links ------------------------------------------------------
while IFS= read -r file; do
  dir=$(dirname "$file")
  # [text](target) where target is not a URL and not a pure anchor.
  grep -oE '\]\([^)]+\)' "$file" 2>/dev/null | sed -E 's/^\]\(//; s/\)$//' | while IFS= read -r target; do
    case "$target" in
      http://*|https://*|mailto:*|'#'*) continue ;;
    esac
    path="${target%%#*}"
    [ -z "$path" ] && continue
    if [ ! -e "$dir/$path" ]; then
      problem "$file: broken link -> $target"
    fi
  done
done < <(md_files)

# --- 2. backticked repository paths ----------------------------------------
# A backticked word that starts with a top-level directory of this repository
# (`docs/...`, `scripts/...`) is a path and must exist. The directories are read
# from git, so a new top-level directory is covered without touching this script.
# Placeholders containing < > * … are skipped. Gitignored paths
# (.claude/settings.local.json) are absent from the checkout and allowed.
tops=$(git ls-files --cached --others --exclude-standard | grep / | cut -d/ -f1 | sort -u \
  | sed -E 's/[.]/\\./g' | paste -sd '|' -)
if [ -n "$tops" ]; then
  while IFS= read -r file; do
    grep -oE "\`($tops)/[^\` ]*\`" "$file" 2>/dev/null \
      | tr -d '`' | sort -u | while IFS= read -r path; do
      case "$path" in
        *'<'*|*'>'*|*'*'*|*'…'*) continue ;;
      esac
      if [ ! -e "$path" ] && ! git check-ignore -q -- "$path"; then
        problem "$file: path does not exist -> $path"
      fi
    done
  done < <(md_files)
fi

# --- 3. instruction files stay short ---------------------------------------
budget=150
for f in AGENTS.md CLAUDE.md; do
  lines=$(wc -l < "$f" | tr -d ' ')
  if [ "$lines" -gt "$budget" ]; then
    problem "$f: $lines lines exceeds the $budget-line budget; move detail into docs/ and link it"
  fi
done

# --- 4. no leftover merge conflict markers ------------------------------------
while IFS= read -r file; do
  # A conflict always has both ends; a lone "=======" is a setext heading.
  if grep -qE '^<<<<<<< ' "$file" && grep -qE '^>>>>>>> ' "$file"; then
    problem "$file: merge conflict markers left in the file"
  fi
done < <(md_files)

# --- 5. replaced words stay out ------------------------------------------------
# The third column of the glossary's 取り違えやすい語 table lists words that were
# replaced (#415). Cells hold several words separated by 、. The table itself is
# the only place they may appear.
glossary=docs/glossary.md
range=$(awk '/^### 取り違えやすい語/{s=NR} s&&NR>s&&/^#/{print s" "NR; exit}' "$glossary")
start=${range% *}; end=${range#* }
banned=$(awk -v a="$start" -v b="$end" -F'|' 'NR>a && NR<b && /^\| / && !/^\| (---|語 )/ {
  n=split($4, w, "、"); for (i=1;i<=n;i++) { gsub(/^ +| +$/, "", w[i]); if (w[i]!="") print w[i] } }' "$glossary")
if [ -z "$start" ] || [ -z "$banned" ]; then
  problem "$glossary: could not read the 使わない語 column of 取り違えやすい語"
else
  while IFS= read -r file; do
    while IFS= read -r word; do
      grep -nF -- "$word" "$file" 2>/dev/null | while IFS=: read -r line _; do
        if [ "$file" = "./$glossary" ] && [ "$line" -gt "$start" ] && [ "$line" -lt "$end" ]; then
          continue
        fi
        problem "$file:$line: uses the replaced word \"$word\" (see 取り違えやすい語 in $glossary)"
      done
    done <<< "$banned"
  done < <(md_files)
fi

if [ -s "$problems" ]; then
  echo "docs-check: FAILED ($(wc -l < "$problems" | tr -d ' ') problems)" >&2
  exit 1
fi
echo "docs-check: ok"
