#!/usr/bin/env bash
# Compares the local toolchain with .tool-versions and explains mismatches.
# Major.minor must match (patch may differ): lint rules change between minors.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1

want() { awk -v tool="$1" '$1 == tool { print $2 }' .tool-versions; }
minor() { echo "$1" | sed -E 's/^v//; s/^([0-9]+\.[0-9]+).*/\1/'; }

status=0
report() { # tool wanted found
  if [ -z "$3" ]; then
    echo "✗ $1: not installed (want $2)"; status=1
  elif [ "$(minor "$2")" != "$(minor "$3")" ]; then
    echo "✗ $1: found $3, want $2 (major.minor must match; CI uses $2)"; status=1
  else
    echo "✓ $1: $3 (want $2)"
  fi
}

# Run inside backend/ so the go.mod toolchain directive applies (Go may download it).
report golang "$(want golang)" "$(cd backend && go version 2>/dev/null | awk '{ sub(/^go/, "", $3); print $3 }')"
report nodejs "$(want nodejs)" "$(node --version 2>/dev/null)"
report golangci-lint "$(want golangci-lint)" "$(golangci-lint version 2>/dev/null | sed -nE 's/.*version v?([0-9]+\.[0-9]+\.[0-9]+).*/\1/p')"
report terraform "$(want terraform)" "$(terraform version 2>/dev/null | head -1 | sed -nE 's/^Terraform v([0-9]+\.[0-9]+\.[0-9]+).*/\1/p')"
# `make actions-lint` falls back to the pinned image, so a running Docker is enough.
docker_running() { docker info >/dev/null 2>&1; }
if command -v actionlint >/dev/null 2>&1 || ! docker_running; then
  report actionlint "$(want actionlint)" "$(actionlint -version 2>/dev/null | head -1 | sed 's/^v//')"
else
  echo "- actionlint: not installed; make actions-lint runs the pinned image $(want actionlint) with Docker"
fi

# Not part of `make check`: the containers need Docker, and CI runs these.
if command -v hadolint >/dev/null 2>&1; then
  report hadolint "$(want hadolint)" "$(hadolint --version 2>/dev/null | sed -nE 's/.*([0-9]+\.[0-9]+\.[0-9]+).*/\1/p')"
elif docker_running; then
  echo "- hadolint: not installed; make dockerfile-lint runs the pinned image $(want hadolint) with Docker"
else
  echo "- hadolint, Docker: not available (optional; make dockerfile-lint, make up and make smoke need them, and CI runs them)"
fi

if [ "$status" -ne 0 ]; then
  echo
  echo "Install the versions in .tool-versions, or expect CI to differ." >&2
  echo "golangci-lint: from backend/, run: bash ../scripts/install-golangci-lint.sh v$(want golangci-lint) \"\$HOME/.local/golangci-lint\" and put that directory on PATH" >&2
fi
exit $status
